import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../shared/canvas";
import { normalizeProjectName } from "../shared/projects";

type InputAssetRow = {
  id: string;
  name: string;
  media_kind: "image" | "video";
  mime_type: string;
  size_bytes: number;
  r2_key: string;
  duration_seconds: number | null;
  created_at: string;
};

type ResultAssetRow = {
  id: string;
  mime_type: string;
  size_bytes: number;
  r2_key: string;
  created_at: string;
};

type FrameRow = { video_asset_id: string; frame_asset_id: string };
type ProjectRow = { id: string; name: string };
type CanvasRow = { board_json: string };

type DuplicateEnv = { DB: D1Database; MEDIA: R2Bucket };

type CopiedAsset = {
  oldId: string;
  newId: string;
  key: string;
  name: string;
  mediaKind: "image" | "video";
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number | null;
  createdAt: string;
};

function extensionForMime(mimeType: string) {
  if (mimeType.includes("png")) return ".png";
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return ".jpg";
  if (mimeType.includes("webp")) return ".webp";
  if (mimeType.includes("quicktime")) return ".mov";
  if (mimeType.includes("mp4")) return ".mp4";
  return "";
}

export function duplicateProjectName(name: string) {
  const suffix = " — cópia";
  const base = name.trim().slice(0, Math.max(1, 80 - suffix.length)).trimEnd();
  return normalizeProjectName(`${base}${suffix}`) ?? "Projeto — cópia";
}

function clearRuntime(node: CanvasNode): CanvasNode {
  const next = { ...node };
  delete next.runId;
  delete next.runStatus;
  delete next.progress;
  delete next.actualCredits;
  if (next.stage && /^(Preparando|Gerando|Retomando|Erro|Conclu|Processando|Na fila)/i.test(next.stage)) delete next.stage;
  return next;
}

export function remapDuplicatedBoard(board: CanvasBoard, assetMap: Map<string, string>): CanvasBoard {
  const mediaUrl = (id: string) => `/api/assets/${id}/content`;
  const nodes = board.nodes.map((original) => {
    const node = clearRuntime(original);
    const mappedAssetId = node.assetId ? assetMap.get(node.assetId) : undefined;
    const mappedPosterId = node.videoPosterAssetId ? assetMap.get(node.videoPosterAssetId) : undefined;
    const referenceItems = node.referenceItems?.map((item) => {
      const id = assetMap.get(item.assetId);
      return id ? { ...item, assetId: id, assetUrl: mediaUrl(id) } : item;
    });
    const resultItems = node.resultItems?.map((item) => {
      const id = assetMap.get(item.assetId);
      return id ? { ...item, assetId: id, assetUrl: mediaUrl(id) } : item;
    });
    const promptMentions = node.promptMentions?.map((mention) => {
      const id = mention.assetId ? assetMap.get(mention.assetId) : undefined;
      return id ? { ...mention, assetId: id } : mention;
    });
    return {
      ...node,
      ...(mappedAssetId ? { assetId: mappedAssetId, assetUrl: mediaUrl(mappedAssetId) } : {}),
      ...(mappedPosterId ? { videoPosterAssetId: mappedPosterId, videoPosterUrl: mediaUrl(mappedPosterId) } : {}),
      ...(referenceItems ? { referenceItems } : {}),
      ...(resultItems ? { resultItems } : {}),
      ...(promptMentions ? { promptMentions } : {}),
    };
  });
  return { ...board, nodes };
}

async function copyR2Asset(env: DuplicateEnv, sourceKey: string, targetKey: string, mimeType: string) {
  const object = await env.MEDIA.get(sourceKey);
  if (!object) throw new Error(`project_duplicate_asset_missing:${sourceKey}`);
  const bytes = await object.arrayBuffer();
  await env.MEDIA.put(targetKey, bytes, { httpMetadata: { contentType: mimeType } });
}

export async function duplicateProject(env: DuplicateEnv, sourceProjectId: string) {
  const source = await env.DB.prepare("SELECT id,name FROM projects WHERE id=?1").bind(sourceProjectId).first<ProjectRow>();
  if (!source) return null;

  const canvasRow = await env.DB.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1").bind(sourceProjectId).first<CanvasRow>();
  const board = canvasRow ? parseCanvasBoard(JSON.parse(canvasRow.board_json)) : null;
  const sourceBoard: CanvasBoard = board ?? { version: 2, viewport: { x: 0, y: 0, zoom: .8 }, nodes: [], edges: [], groups: [] };

  const inputRows = (await env.DB.prepare(
    "SELECT id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at FROM canvas_input_assets WHERE project_id=?1"
  ).bind(sourceProjectId).all<InputAssetRow>()).results ?? [];
  const resultRows = (await env.DB.prepare(
    "SELECT id,mime_type,size_bytes,r2_key,created_at FROM generation_results WHERE project_id=?1"
  ).bind(sourceProjectId).all<ResultAssetRow>()).results ?? [];
  const frameRows = (await env.DB.prepare(
    `SELECT f.video_asset_id,f.frame_asset_id
     FROM canvas_asset_frames f
     JOIN canvas_input_assets a ON a.id=f.video_asset_id
     WHERE a.project_id=?1`
  ).bind(sourceProjectId).all<FrameRow>()).results ?? [];

  const newProjectId = crypto.randomUUID();
  const now = new Date().toISOString();
  const copiedKeys: string[] = [];
  const copiedAssets: CopiedAsset[] = [];
  const assetMap = new Map<string, string>();

  try {
    for (const row of inputRows) {
      const newId = crypto.randomUUID();
      const key = `canvas-input/${newProjectId}/${newId}${extensionForMime(row.mime_type)}`;
      await copyR2Asset(env, row.r2_key, key, row.mime_type);
      copiedKeys.push(key);
      assetMap.set(row.id, newId);
      copiedAssets.push({ oldId: row.id, newId, key, name: row.name, mediaKind: row.media_kind, mimeType: row.mime_type, sizeBytes: row.size_bytes, durationSeconds: row.duration_seconds, createdAt: now });
    }

    for (const row of resultRows) {
      const newId = crypto.randomUUID();
      const key = `canvas-input/${newProjectId}/${newId}${extensionForMime(row.mime_type)}`;
      await copyR2Asset(env, row.r2_key, key, row.mime_type);
      copiedKeys.push(key);
      assetMap.set(row.id, newId);
      copiedAssets.push({ oldId: row.id, newId, key, name: "Resultado duplicado", mediaKind: row.mime_type.startsWith("video/") ? "video" : "image", mimeType: row.mime_type, sizeBytes: row.size_bytes, durationSeconds: null, createdAt: now });
    }

    const duplicatedBoard = remapDuplicatedBoard(sourceBoard, assetMap);
    const statements: D1PreparedStatement[] = [
      env.DB.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES(?1,?2,?3,?3)").bind(newProjectId, duplicateProjectName(source.name), now),
      env.DB.prepare("INSERT INTO project_canvases(project_id,board_json,version,updated_at) VALUES(?1,?2,2,?3)").bind(newProjectId, JSON.stringify(duplicatedBoard), now),
    ];

    for (const asset of copiedAssets) {
      statements.push(env.DB.prepare(
        `INSERT INTO canvas_input_assets(id,project_id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)`
      ).bind(asset.newId, newProjectId, asset.name, asset.mediaKind, asset.mimeType, asset.sizeBytes, asset.key, asset.durationSeconds, asset.createdAt));
    }

    for (const frame of frameRows) {
      const videoId = assetMap.get(frame.video_asset_id);
      const frameId = assetMap.get(frame.frame_asset_id);
      if (videoId && frameId) statements.push(env.DB.prepare(
        "INSERT INTO canvas_asset_frames(video_asset_id,frame_asset_id,created_at) VALUES(?1,?2,?3)"
      ).bind(videoId, frameId, now));
    }

    await env.DB.batch(statements);
    return { id: newProjectId, name: duplicateProjectName(source.name), createdAt: now, updatedAt: now };
  } catch (error) {
    await Promise.allSettled(copiedKeys.map((key) => env.MEDIA.delete(key)));
    throw error;
  }
}
