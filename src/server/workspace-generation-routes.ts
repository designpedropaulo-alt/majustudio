import { Hono } from "hono";
import type { DnaAuthorityGroup } from "../shared/dna";
import type { GenerationKind, GenerationPreflightSnapshot, GenerationReferenceSnapshot } from "../shared/generation";
import type { GenerationJobStatus, GenerationRequest } from "../shared/generation-execution";
import { DEFAULT_IMAGE_GENERATION_CONFIG, parseImageGenerationConfig, type ImageGenerationConfig } from "../shared/image-generation-config";
import { parseImageAnimationConfig } from "../shared/image-animation-config";
import { DEFAULT_MOTION_VIDEO_CONFIG } from "../shared/video-generation-config";
import {
  normalizeWorkspaceSnapshot,
  type WorkspaceGenerationNode,
  type WorkspaceResultNode,
  type WorkspaceSnapshot,
} from "../shared/workspace";
import {
  pollWorkspaceImage,
  prepareWorkspaceImageReferences,
  submitWorkspaceImage,
  type WorkspaceImageReference,
  type WorkspaceImageOutput,
} from "./workspace-image-provider";
import {
  pollWorkspaceVideo,
  submitWorkspaceVideo,
  type WorkspaceVideoConfig,
  type WorkspaceVideoInput,
  type WorkspaceVideoOutput,
} from "./workspace-video-provider";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  POYO_API_KEY?: string;
  POYO_BASE_URL?: string;
  ENABLE_PAID_IMAGE_PROVIDER?: string;
  ENABLE_PAID_VIDEO_PROVIDER?: string;
  PROVIDER_MEDIA_ORIGIN?: string;
};

type WorkspaceRow = { snapshot_json: string };
type JobRow = {
  id: string;
  project_id: string;
  preflight_id: string;
  source_node_id: string;
  kind: GenerationKind;
  status: GenerationJobStatus;
  request_json: string;
  provider_key: string | null;
  provider_task_id: string | null;
  error_code: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  cancel_requested: number;
};
type ResultRow = {
  id: string;
  job_id: string;
  project_id: string;
  source_node_id: string;
  result_node_id: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  created_at: string;
};
type LibraryRow = {
  id: string;
  name: string;
  r2_key: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
};
type DnaRow = { traits_json: string; rules_json: string; identity_board_asset_id: string | null };
type AuthorityRow = { group_key: DnaAuthorityGroup; asset_id: string };

export const workspaceGenerationRoutes = new Hono<{ Bindings: Bindings }>();

function jobDto(row: JobRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceNodeId: row.source_node_id,
    status: row.status,
    providerKey: row.provider_key,
    errorCode: row.error_code,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

function resultDto(row: ResultRow & { library_asset_id?: string | null; duration_seconds?: number | null }) {
  return {
    id: row.id,
    jobId: row.job_id,
    projectId: row.project_id,
    sourceNodeId: row.source_node_id,
    resultNodeId: row.result_node_id,
    libraryAssetId: row.library_asset_id ?? null,
    mimeType: row.mime_type,
    mediaKind: row.mime_type.startsWith("video/") ? "video" as const : "image" as const,
    durationSeconds: row.duration_seconds ?? null,
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
    url: `/api/generation-results/${row.id}/media`,
  };
}

async function loadWorkspace(db: D1Database, projectId: string) {
  const row = await db.prepare("SELECT snapshot_json FROM project_workspaces WHERE project_id=?1")
    .bind(projectId).first<WorkspaceRow>();
  if (!row) return null;
  try { return normalizeWorkspaceSnapshot(JSON.parse(row.snapshot_json)); } catch { return null; }
}

async function saveWorkspace(db: D1Database, projectId: string, snapshot: WorkspaceSnapshot) {
  await db.prepare("UPDATE project_workspaces SET snapshot_json=?1,updated_at=?2 WHERE project_id=?3")
    .bind(JSON.stringify(snapshot), new Date().toISOString(), projectId).run();
}

async function loadLibraryAsset(db: D1Database, assetId: string) {
  return db.prepare("SELECT id,name,r2_key,mime_type,size_bytes,duration_seconds FROM library_assets WHERE id=?1")
    .bind(assetId).first<LibraryRow>();
}

async function providerReference(env: Bindings, asset: LibraryRow, role: string): Promise<WorkspaceImageReference> {
  const object = await env.MEDIA.get(asset.r2_key);
  if (!object) throw new Error("generation_reference_blob_not_found");
  if (object.size > 10 * 1024 * 1024) throw new Error("generation_reference_too_large");
  return {
    assetId: asset.id,
    name: asset.name,
    role,
    mimeType: asset.mime_type.split(";")[0],
    bytes: new Uint8Array(await object.arrayBuffer()),
  };
}

function expandReferenceNodes(snapshot: WorkspaceSnapshot, sourceNodeId: string) {
  const incoming = snapshot.edges.filter((edge) => edge.target === sourceNodeId && edge.role === "reference");
  const expanded: WorkspaceSnapshot["nodes"] = [];
  const seen = new Set<string>();

  const addNode = (node: WorkspaceSnapshot["nodes"][number] | undefined) => {
    if (!node || seen.has(node.id)) return;
    if (node.type === "references") {
      for (const memberId of node.memberNodeIds) {
        addNode(snapshot.nodes.find((item) => item.id === memberId));
      }
      return;
    }
    seen.add(node.id);
    expanded.push(node);
  };

  for (const edge of incoming) {
    addNode(snapshot.nodes.find((item) => item.id === edge.source));
  }
  return expanded;
}

async function buildInputs(env: Bindings, snapshot: WorkspaceSnapshot, sourceNodeId: string) {
  const incoming = snapshot.edges.filter((edge) => edge.target === sourceNodeId);
  const referenceNodes = expandReferenceNodes(snapshot, sourceNodeId);
  const references: GenerationReferenceSnapshot[] = [];
  const providerReferences: WorkspaceImageReference[] = [];
  const textParts: string[] = [];
  const seen = new Set<string>();

  for (const node of referenceNodes) {
    if (node.type === "text") {
      const text = node.text.trim();
      if (!text) continue;
      textParts.push(text);
      references.push({
        sourceId: node.id,
        sourceKind: "workspace_text",
        role: "instruction",
        assetId: null,
        text,
        name: "Texto",
        mediaKind: null,
        mimeType: "text/plain",
        sizeBytes: new TextEncoder().encode(text).byteLength,
        durationSeconds: null,
      });
      continue;
    }

    if (node.type !== "asset" && node.type !== "result" && node.type !== "upload" && node.type !== "frame" && node.type !== "upscale") continue;
    if (node.type === "upload" && (!node.assetId || !node.mediaKind)) continue;
    if (node.type === "frame" && !node.frameAssetId) continue;
    if (node.type === "upscale" && !node.outputAssetId) continue;
    if (node.type !== "frame" && node.type !== "upscale" && node.mediaKind !== "image") continue;
    const assetId = node.type === "asset"
      ? node.assetId
      : node.type === "result"
        ? node.libraryAssetId
        : node.type === "frame"
          ? node.frameAssetId
          : node.type === "upscale"
            ? node.outputAssetId
            : node.assetId;
    if (!assetId || seen.has(assetId)) continue;
    const asset = await loadLibraryAsset(env.DB, assetId);
    if (!asset) throw new Error("generation_reference_not_found");
    seen.add(asset.id);
    references.push({
      sourceId: node.id,
      sourceKind: node.type === "result" ? "workspace_result" : node.type === "upload" ? "workspace_upload" : "workspace_asset",
      role: "reference",
      assetId: asset.id,
      text: null,
      name: asset.name,
      mediaKind: "image",
      mimeType: asset.mime_type,
      sizeBytes: asset.size_bytes,
      durationSeconds: null,
    });
    providerReferences.push(await providerReference(env, asset, "reference"));
  }

  const dnaEdge = incoming.find((item) => item.role === "identity");
  const dnaNode = dnaEdge ? snapshot.nodes.find((item) => item.id === dnaEdge.source && item.type === "dna") : null;
  let dna: GenerationPreflightSnapshot["dna"] = null;
  let identityPrompt = "";

  if (dnaNode?.type === "dna") {
    const row = await env.DB.prepare(
      "SELECT traits_json,rules_json,identity_board_asset_id FROM dna_profiles WHERE id='maju'",
    ).first<DnaRow>();
    if (!row) throw new Error("maju_dna_not_found");

    const authorities = (await env.DB.prepare(
      `SELECT group_key,asset_id FROM dna_authority_assets
       WHERE profile_id='maju'
       ORDER BY CASE group_key WHEN 'face_close' THEN 0 WHEN 'expression_angle' THEN 1 WHEN 'full_body' THEN 2 ELSE 3 END,sort_order ASC`,
    ).all<AuthorityRow>()).results ?? [];

    const authorityIds = {
      faceClose: authorities.filter((item) => item.group_key === "face_close").map((item) => item.asset_id),
      expressionAngle: authorities.filter((item) => item.group_key === "expression_angle").map((item) => item.asset_id),
      fullBody: authorities.filter((item) => item.group_key === "full_body").map((item) => item.asset_id),
      back: authorities.filter((item) => item.group_key === "back").map((item) => item.asset_id),
    };
    const traits = JSON.parse(row.traits_json) as unknown;
    const rules = JSON.parse(row.rules_json) as string[];
    dna = {
      profileId: "maju",
      traits,
      rules,
      identityBoardAssetId: row.identity_board_asset_id,
      authorityAssetIds: authorityIds,
    };

    const identityIds = [
      row.identity_board_asset_id,
      ...authorityIds.faceClose.slice(0, 3),
      ...authorityIds.expressionAngle.slice(0, 2),
      ...authorityIds.fullBody.slice(0, 1),
      ...authorityIds.back.slice(0, 1),
    ].filter((value): value is string => Boolean(value));

    for (const assetId of identityIds) {
      if (seen.has(assetId)) continue;
      const asset = await loadLibraryAsset(env.DB, assetId);
      if (!asset) continue;
      seen.add(asset.id);
      references.push({
        sourceId: dnaNode.id,
        sourceKind: "maju_dna",
        role: "identity",
        assetId: asset.id,
        text: null,
        name: asset.name,
        mediaKind: "image",
        mimeType: asset.mime_type,
        sizeBytes: asset.size_bytes,
        durationSeconds: null,
      });
      providerReferences.push(await providerReference(env, asset, "identity"));
    }

    identityPrompt = [
      "",
      "MAJU CANONICAL IDENTITY — highest identity authority.",
      `Canonical traits: ${JSON.stringify(traits)}`,
      `Fixed identity rules: ${rules.join(" | ")}`,
      "Preserve MAJU identity naturally. Do not invent tattoos, jewelry or body changes.",
    ].join("\n");
  }

  const referenceTextPrompt = textParts.length
    ? ["", "CONNECTED TEXT CONTEXT:", ...textParts.map((text, index) => `${index + 1}. ${text}`)].join("\n")
    : "";

  return { references, providerReferences, dna, identityPrompt, referenceTextPrompt };
}

function imageConfig(snapshot: WorkspaceSnapshot): ImageGenerationConfig {
  return {
    ...DEFAULT_IMAGE_GENERATION_CONFIG,
    model: snapshot.settings.image.model,
    quality: snapshot.settings.image.quality,
    resolution: snapshot.settings.resolution,
    aspectRatio: snapshot.settings.ratio,
  };
}

function videoConfig(snapshot: WorkspaceSnapshot): WorkspaceVideoConfig {
  return {
    model: snapshot.settings.video.model,
    resolution: snapshot.settings.video.resolution,
    durationSeconds: snapshot.settings.video.durationSeconds,
    movement: snapshot.settings.video.movement,
    aspectRatio: snapshot.settings.video.aspectRatio,
    motionResolution: snapshot.settings.video.motionResolution,
    characterOrientation: snapshot.settings.video.characterOrientation,
  };
}

async function createProviderMediaUrl(
  env: Bindings,
  origin: string,
  asset: LibraryRow,
) {
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO provider_media_tokens(token,asset_id,r2_key,mime_type,expires_at,created_at) VALUES(?1,?2,?3,?4,?5,?6)",
  ).bind(token,asset.id,asset.r2_key,asset.mime_type,expiresAt,new Date().toISOString()).run();

  const mimeType = asset.mime_type.split(";")[0].trim().toLowerCase();
  const extension = mimeType === "image/jpeg" ? "jpg"
    : mimeType === "image/png" ? "png"
      : mimeType === "image/webp" ? "webp"
        : mimeType === "video/quicktime" ? "mov"
          : mimeType === "video/x-m4v" ? "m4v"
            : mimeType === "video/mp4" ? "mp4"
              : "bin";
  const publicOrigin = env.PROVIDER_MEDIA_ORIGIN?.trim().replace(/\/$/, "") || origin;
  return `${publicOrigin}/provider-media/${token}/source.${extension}`;
}

async function videoInputFromAsset(
  env: Bindings,
  assetId: string,
  mediaKind: "image" | "video",
  origin: string,
): Promise<WorkspaceVideoInput> {
  const asset = await loadLibraryAsset(env.DB, assetId);
  if (!asset) throw new Error("video_reference_not_found");
  const object = await env.MEDIA.get(asset.r2_key);
  if (!object) throw new Error("video_reference_blob_not_found");
  const max = mediaKind === "image" ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
  if (!object.size || object.size > max) throw new Error(`video_reference_invalid_${mediaKind}_size`);
  return {
    assetId: asset.id,
    name: asset.name,
    mediaKind,
    mimeType: asset.mime_type.split(";")[0],
    durationSeconds: asset.duration_seconds,
    bytes: new Uint8Array(await object.arrayBuffer()),
    publicUrl: await createProviderMediaUrl(env, origin, asset),
  };
}

async function buildVideoInputs(
  env: Bindings,
  snapshot: WorkspaceSnapshot,
  sourceNodeId: string,
  origin: string,
) {
  const base = await buildInputs(env, snapshot, sourceNodeId);
  const mediaNodes = expandReferenceNodes(snapshot, sourceNodeId)
    .filter((node): node is Extract<typeof snapshot.nodes[number], { type: "asset" | "result" | "upload" | "frame" | "upscale" | "tiktok" }> =>
      Boolean(
        (node.type === "asset" || node.type === "result") ||
        (node.type === "upload" && node.assetId && node.mediaKind) ||
        (node.type === "frame" && node.frameAssetId) ||
        (node.type === "upscale" && node.outputAssetId) ||
        (node.type === "tiktok" && node.assetId)
      )
    );

  const imageNode = mediaNodes.find((node) => node.type === "frame" || node.type === "upscale" || node.mediaKind === "image");
  const videoNode = mediaNodes.find((node) => node.type !== "frame" && node.type !== "upscale" && node.mediaKind === "video");
  const imageAssetId = imageNode
    ? imageNode.type === "asset" ? imageNode.assetId : imageNode.type === "result" ? imageNode.libraryAssetId : imageNode.type === "frame" ? imageNode.frameAssetId : imageNode.type === "upscale" ? imageNode.outputAssetId : imageNode.assetId
    : null;
  const videoAssetId = videoNode && videoNode.type !== "frame" && videoNode.type !== "upscale"
    ? videoNode.type === "asset" ? videoNode.assetId : videoNode.type === "result" ? videoNode.libraryAssetId : videoNode.assetId
    : null;
  let anchor: WorkspaceVideoInput | null = imageAssetId
    ? await videoInputFromAsset(env, imageAssetId, "image", origin)
    : null;

  if (!anchor && base.providerReferences.length) {
    const reference = base.providerReferences[0];
    const asset = await loadLibraryAsset(env.DB, reference.assetId);
    if (!asset) throw new Error("video_reference_not_found");
    anchor = {
      assetId: reference.assetId,
      name: reference.name,
      mediaKind: "image",
      mimeType: reference.mimeType,
      durationSeconds: null,
      bytes: reference.bytes,
      publicUrl: await createProviderMediaUrl(env, origin, asset),
    };
  }

  if (!anchor) throw new Error("video_anchor_image_required");

  const inputs: WorkspaceVideoInput[] = [anchor];
  const references = [...base.references];

  if (imageAssetId) {
    const existing = references.find((reference) => reference.assetId === imageAssetId);
    if (existing) existing.role = "anchor";
  } else {
    const existing = references.find((reference) => reference.assetId === anchor.assetId);
    if (existing) existing.role = "anchor";
  }

  if (videoNode && videoAssetId) {
    const video = await videoInputFromAsset(env, videoAssetId, "video", origin);
    inputs.push(video);
    const asset = await loadLibraryAsset(env.DB, videoAssetId);
    references.push({
      sourceId: videoNode.id,
      sourceKind: videoNode.type === "asset" ? "workspace_asset" : videoNode.type === "result" ? "workspace_result" : "workspace_upload",
      role: "source",
      assetId: videoAssetId,
      text: null,
      name: videoNode.name,
      mediaKind: "video",
      mimeType: asset?.mime_type ?? null,
      sizeBytes: asset?.size_bytes ?? null,
      durationSeconds: asset?.duration_seconds ?? null,
    });
  }

  return {
    ...base,
    references,
    inputs,
    sourceVideoDurationSeconds: videoNode
      ? inputs.find((item) => item.mediaKind === "video")?.durationSeconds ?? null
      : null,
  };
}

type WorkspaceVideoRequest = GenerationRequest & {
  workspaceVideoConfig: WorkspaceVideoConfig;
  workspaceVideoProvider: {
    providerKey: "poyo-kling-image-to-video" | "poyo-kling-motion-control";
    providerModel: string;
    estimatedCredits: number;
    durationSeconds: number | null;
  };
};

async function patchGenerationNode(
  db: D1Database,
  projectId: string,
  sourceNodeId: string,
  patch: Partial<Pick<WorkspaceGenerationNode, "status" | "jobIds" | "errorCode">>,
) {
  const snapshot = await loadWorkspace(db, projectId);
  if (!snapshot) return;
  snapshot.nodes = snapshot.nodes.map((node) =>
    node.id === sourceNodeId && node.type === "generation" ? { ...node, ...patch } : node
  );
  await saveWorkspace(db, projectId, snapshot);
}

async function updateAggregateStatus(db: D1Database, projectId: string, sourceNodeId: string, preflightId: string) {
  const rows = (await db.prepare(
    "SELECT status,error_code FROM generation_jobs WHERE project_id=?1 AND source_node_id=?2 AND preflight_id=?3 ORDER BY created_at ASC",
  ).bind(projectId, sourceNodeId, preflightId).all<{ status: GenerationJobStatus; error_code: string | null }>()).results ?? [];
  if (!rows.length) return;
  if (rows.some((row) => row.status === "queued" || row.status === "running")) {
    await patchGenerationNode(db, projectId, sourceNodeId, { status: "running", errorCode: null });
    return;
  }
  const failed = rows.find((row) => row.status === "failed");
  await patchGenerationNode(db, projectId, sourceNodeId, {
    status: failed ? "failed" : "succeeded",
    errorCode: failed?.error_code ?? null,
  });
}

async function appendResultNode(db: D1Database, projectId: string, sourceNodeId: string, result: WorkspaceResultNode) {
  const snapshot = await loadWorkspace(db, projectId);
  if (!snapshot) return;
  if (!snapshot.nodes.some((node) => node.id === result.id)) snapshot.nodes.push(result);
  if (!snapshot.edges.some((edge) => edge.source === sourceNodeId && edge.target === result.id && edge.role === "result")) {
    snapshot.edges.push({ id: `result:${sourceNodeId}:${result.id}`, source: sourceNodeId, target: result.id, role: "result" });
  }
  await saveWorkspace(db, projectId, snapshot);
}

function parseRequest(row: JobRow) {
  try {
    const request = JSON.parse(row.request_json) as GenerationRequest;
    const config = parseImageGenerationConfig(request.imageGenerationConfig ?? request.preflight.imageGenerationConfig);
    return config ? { request, config } : null;
  } catch {
    return null;
  }
}

function parseVideoRequest(row: JobRow) {
  try {
    const request = JSON.parse(row.request_json) as WorkspaceVideoRequest;
    const config = request.workspaceVideoConfig;
    const provider = request.workspaceVideoProvider;
    if (!config || !provider) return null;
    if (provider.providerKey !== "poyo-kling-image-to-video" && provider.providerKey !== "poyo-kling-motion-control") return null;
    if (provider.providerKey === "poyo-kling-image-to-video" && !parseImageAnimationConfig({
      model: config.model,
      resolution: config.resolution,
      durationSeconds: config.durationSeconds,
      movement: config.movement,
      aspectRatio: config.aspectRatio,
    })) return null;
    if (provider.providerKey === "poyo-kling-motion-control" &&
        config.motionResolution !== "720p" && config.motionResolution !== "1080p") return null;
    if (typeof provider.providerModel !== "string" || !provider.providerModel) return null;
    return { request, config, provider };
  } catch {
    return null;
  }
}

async function finalizeResult(env: Bindings, row: JobRow, request: GenerationRequest, config: ImageGenerationConfig, output: WorkspaceImageOutput) {
  const resultId = `result-${row.id}`;
  const resultNodeId = `result-node-${row.id}`;
  const libraryAssetId = `generation-${row.id}`;
  const finishedAt = new Date().toISOString();
  const name = request.preflight.prompt.trim().replace(/\s+/g, " ").slice(0, 120) || "Imagem gerada";
  const extension = output.mimeType === "image/jpeg" ? "jpg" : output.mimeType === "image/webp" ? "webp" : "png";
  const r2Key = `generation-results/${row.project_id}/${row.id}/${resultId}.${extension}`;
  const providerModel = typeof output.metadata.providerModel === "string" ? output.metadata.providerModel : config.model;
  const providerKey = `poyo-${providerModel}`;

  await env.MEDIA.put(r2Key, output.bytes, { httpMetadata: { contentType: output.mimeType } });
  const metadata = { ...output.metadata, providerKey, imageGenerationConfig: config };

  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR IGNORE INTO generation_results(
        id,job_id,project_id,source_node_id,result_node_id,r2_key,mime_type,size_bytes,width,height,metadata_json,created_at
      ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`,
    ).bind(resultId,row.id,row.project_id,row.source_node_id,resultNodeId,r2Key,output.mimeType,output.bytes.byteLength,output.width,output.height,JSON.stringify(metadata),finishedAt),
    env.DB.prepare(
      `INSERT OR IGNORE INTO library_assets(
        id,name,kind,identity_variant,identity_role,mime_type,size_bytes,duration_seconds,r2_key,created_at,favorite,source_type,source_ref
      ) VALUES(?1,?2,'generated_image',NULL,NULL,?3,?4,NULL,?5,?6,0,'generated',?7)`,
    ).bind(libraryAssetId,name,output.mimeType,output.bytes.byteLength,r2Key,finishedAt,resultId),
    env.DB.prepare(
      `INSERT OR IGNORE INTO generation_provenance(
        result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at
      ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)`,
    ).bind(
      resultId,JSON.stringify(request),JSON.stringify(request.preflight),
      request.preflight.dna ? JSON.stringify(request.preflight.dna) : null,
      JSON.stringify(request.preflight.references),
      providerKey,
      providerModel,
      JSON.stringify(config),finishedAt,
    ),
    env.DB.prepare(
      "INSERT OR IGNORE INTO generation_result_lineage(child_result_id,parent_result_id,relation,created_at) VALUES(?1,NULL,'generated',?2)",
    ).bind(resultId,finishedAt),
    env.DB.prepare("UPDATE generation_jobs SET status='succeeded',finished_at=?2,error_code=NULL WHERE id=?1")
      .bind(row.id,finishedAt),
  ]);

  const snapshot = await loadWorkspace(env.DB, row.project_id);
  const source = snapshot?.nodes.find((node) => node.id === row.source_node_id && node.type === "generation");
  const resultIndex = source?.type === "generation" ? source.jobIds.indexOf(row.id) : 0;
  await appendResultNode(env.DB,row.project_id,row.source_node_id,{
    id: resultNodeId,
    type: "result",
    x: (source?.x ?? 160) + 280 + Math.max(0,resultIndex) * 34,
    y: (source?.y ?? 120) + Math.max(0,resultIndex) * 36,
    resultId,
    libraryAssetId,
    name,
    mediaKind: "image",
    durationSeconds: null,
    jobId: row.id,
  });
  await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
}

async function finalizeVideoResult(
  env: Bindings,
  row: JobRow,
  request: WorkspaceVideoRequest,
  output: WorkspaceVideoOutput,
) {
  const resultId = `result-${row.id}`;
  const resultNodeId = `result-node-${row.id}`;
  const libraryAssetId = `generation-${row.id}`;
  const finishedAt = new Date().toISOString();
  const name = request.prompt.trim().replace(/\s+/g, " ").slice(0, 120) || "Vídeo gerado";
  const r2Key = `generation-results/${row.project_id}/${row.id}/${resultId}.mp4`;
  await env.MEDIA.put(r2Key, output.bytes, { httpMetadata: { contentType: output.mimeType } });

  const metadata = {
    ...output.metadata,
    workspaceVideoConfig: request.workspaceVideoConfig,
    providerKey: request.workspaceVideoProvider.providerKey,
  };

  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR IGNORE INTO generation_results(
        id,job_id,project_id,source_node_id,result_node_id,r2_key,mime_type,size_bytes,width,height,metadata_json,created_at
      ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,NULL,NULL,?9,?10)`,
    ).bind(resultId,row.id,row.project_id,row.source_node_id,resultNodeId,r2Key,output.mimeType,output.bytes.byteLength,JSON.stringify(metadata),finishedAt),
    env.DB.prepare(
      `INSERT OR IGNORE INTO library_assets(
        id,name,kind,identity_variant,identity_role,mime_type,size_bytes,duration_seconds,r2_key,created_at,favorite,source_type,source_ref
      ) VALUES(?1,?2,'video',NULL,NULL,?3,?4,?5,?6,?7,0,'generated',?8)`,
    ).bind(libraryAssetId,name,output.mimeType,output.bytes.byteLength,output.durationSeconds,r2Key,finishedAt,resultId),
    env.DB.prepare(
      `INSERT OR IGNORE INTO generation_provenance(
        result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at
      ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)`,
    ).bind(
      resultId,
      JSON.stringify(request),
      JSON.stringify(request.preflight),
      request.preflight.dna ? JSON.stringify(request.preflight.dna) : null,
      JSON.stringify(request.preflight.references),
      request.workspaceVideoProvider.providerKey,
      request.workspaceVideoProvider.providerModel,
      JSON.stringify(request.workspaceVideoConfig),
      finishedAt,
    ),
    env.DB.prepare(
      "INSERT OR IGNORE INTO generation_result_lineage(child_result_id,parent_result_id,relation,created_at) VALUES(?1,NULL,'generated',?2)",
    ).bind(resultId,finishedAt),
    env.DB.prepare("UPDATE generation_jobs SET status='succeeded',finished_at=?2,error_code=NULL WHERE id=?1")
      .bind(row.id,finishedAt),
  ]);

  const snapshot = await loadWorkspace(env.DB,row.project_id);
  const source = snapshot?.nodes.find((node) => node.id === row.source_node_id && node.type === "generation");
  const resultIndex = source?.type === "generation" ? source.jobIds.indexOf(row.id) : 0;
  await appendResultNode(env.DB,row.project_id,row.source_node_id,{
    id: resultNodeId,
    type: "result",
    x: (source?.x ?? 160) + 280 + Math.max(0,resultIndex) * 34,
    y: (source?.y ?? 120) + Math.max(0,resultIndex) * 36,
    resultId,
    libraryAssetId,
    name,
    mediaKind: "video",
    durationSeconds: output.durationSeconds,
    jobId: row.id,
  });
  await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
}

async function refreshVideoJob(env: Bindings, row: JobRow) {
  if (row.status !== "running" || !row.provider_task_id) return row;
  if (row.cancel_requested === 1) {
    const now = new Date().toISOString();
    await env.DB.prepare(
      "UPDATE generation_jobs SET status='failed',error_code='generation_cancelled',finished_at=?2 WHERE id=?1",
    ).bind(row.id,now).run();
    await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
    return null;
  }
  const parsed = parseVideoRequest(row);
  if (!parsed) {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code='invalid_video_generation_request',finished_at=?2 WHERE id=?1")
      .bind(row.id,now).run();
    await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
    return null;
  }

  const poll = await pollWorkspaceVideo(env,row.provider_task_id,{
    providerKey: parsed.provider.providerKey,
    providerModel: parsed.provider.providerModel,
    estimatedCredits: parsed.provider.estimatedCredits,
    durationSeconds: parsed.provider.durationSeconds,
  });
  if (poll.status === "pending") return row;
  if (poll.status === "failed") {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1")
      .bind(row.id,poll.errorCode,now).run();
    await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
    return null;
  }

  await finalizeVideoResult(env,row,parsed.request,poll.output);
  return null;
}

async function refreshJob(env: Bindings, row: JobRow) {
  if (row.kind === "video_animate" || row.kind === "video_replicate") {
    return refreshVideoJob(env,row);
  }
  if (row.status !== "running" || !row.provider_task_id) return row;
  if (row.cancel_requested === 1) {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code='generation_cancelled',finished_at=?2 WHERE id=?1")
      .bind(row.id,now).run();
    await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
    return null;
  }

  const parsed = parseRequest(row);
  if (!parsed) {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code='invalid_generation_request',finished_at=?2 WHERE id=?1")
      .bind(row.id,now).run();
    await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
    return null;
  }

  const poll = await pollWorkspaceImage(env,row.provider_task_id,parsed.config);
  if (poll.status === "pending") return row;
  if (poll.status === "failed") {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1")
      .bind(row.id,poll.errorCode,now).run();
    await updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id);
    return null;
  }

  await finalizeResult(env,row,parsed.request,parsed.config,poll.output);
  return null;
}

async function startVideoGeneration(
  env: Bindings,
  projectId: string,
  snapshot: WorkspaceSnapshot,
  sourceNode: WorkspaceGenerationNode,
  origin: string,
) {
  if (env.ENABLE_PAID_VIDEO_PROVIDER !== "true" || !env.POYO_API_KEY?.trim()) {
    throw new Error("video_provider_not_ready");
  }

  const context = await buildVideoInputs(env,snapshot,sourceNode.id,origin);
  const config = videoConfig(snapshot);
  const prompt = `${sourceNode.prompt.trim()}${context.referenceTextPrompt}${context.identityPrompt}`;
  const hasSourceVideo = context.inputs.some((item) => item.mediaKind === "video");
  const kind: GenerationKind = hasSourceVideo ? "video_replicate" : "video_animate";
  const preflightId = crypto.randomUUID();
  const now = new Date().toISOString();
  const preflight: GenerationPreflightSnapshot = {
    version: 1,
    id: preflightId,
    projectId,
    sourceNodeId: sourceNode.id,
    kind,
    prompt,
    controls: {
      composition: "preserve",
      clothes: "preserve",
      scene: "preserve",
      identity: context.dna ? "maju" : "free",
    },
    videoGenerationConfig: kind === "video_replicate"
      ? {
          ...DEFAULT_MOTION_VIDEO_CONFIG,
          resolution: config.motionResolution,
          characterOrientation: config.characterOrientation,
        }
      : undefined,
    references: context.references,
    dna: context.dna,
    ready: true,
    issues: [],
    provider: null,
    createdAt: now,
  };

  await env.DB.prepare(
    "INSERT INTO generation_preflights(id,project_id,source_node_id,kind,ready,snapshot_json,created_at) VALUES(?1,?2,?3,?4,1,?5,?6)",
  ).bind(preflightId,projectId,sourceNode.id,kind,JSON.stringify(preflight),now).run();

  const jobIds: string[] = [];
  for (let index = 0; index < snapshot.settings.quantity; index += 1) {
    const jobId = crypto.randomUUID();
    const baseRequest: GenerationRequest = {
      version: 1,
      projectId,
      preflightId,
      sourceNodeId: sourceNode.id,
      kind,
      prompt,
      preflight,
      videoGenerationConfig: preflight.videoGenerationConfig,
    };

    await env.DB.prepare(
      `INSERT INTO generation_jobs(
        id,project_id,preflight_id,source_node_id,kind,status,idempotency_key,request_json,provider_key,error_code,created_at
      ) VALUES(?1,?2,?3,?4,?5,'queued',?6,?7,NULL,NULL,?8)`,
    ).bind(
      jobId,
      projectId,
      preflightId,
      sourceNode.id,
      kind,
      `workspace:${sourceNode.id}:${preflightId}:${index}`,
      JSON.stringify(baseRequest),
      now,
    ).run();
    jobIds.push(jobId);

    try {
      const submitted = await submitWorkspaceVideo(env,prompt,config,context.inputs);
      const request: WorkspaceVideoRequest = {
        ...baseRequest,
        kind: submitted.generationKind,
        workspaceVideoConfig: config,
        workspaceVideoProvider: {
          providerKey: submitted.providerKey,
          providerModel: submitted.providerModel,
          estimatedCredits: submitted.estimatedCredits,
          durationSeconds: context.sourceVideoDurationSeconds ?? config.durationSeconds,
        },
      };
      await env.DB.prepare(
        `UPDATE generation_jobs
         SET kind=?2,status='running',provider_key=?3,provider_task_id=?4,request_json=?5,started_at=?6
         WHERE id=?1`,
      ).bind(
        jobId,
        submitted.generationKind,
        submitted.providerKey,
        submitted.taskId,
        JSON.stringify(request),
        new Date().toISOString(),
      ).run();
    } catch (error) {
      const code = error instanceof Error ? error.message.slice(0,300) : "video_generation_submit_failed";
      await env.DB.prepare(
        "UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1",
      ).bind(jobId,code,new Date().toISOString()).run();
    }
  }

  await patchGenerationNode(env.DB,projectId,sourceNode.id,{ status: "running",jobIds,errorCode: null });
  await updateAggregateStatus(env.DB,projectId,sourceNode.id,preflightId);

  return (await env.DB.prepare(
    `SELECT id,project_id,preflight_id,source_node_id,kind,status,request_json,provider_key,provider_task_id,error_code,created_at,started_at,finished_at,cancel_requested
     FROM generation_jobs WHERE project_id=?1 AND source_node_id=?2 AND preflight_id=?3 ORDER BY created_at ASC`,
  ).bind(projectId,sourceNode.id,preflightId).all<JobRow>()).results ?? [];
}

workspaceGenerationRoutes.post("/projects/:id/workspace-generations", async (c) => {
  const projectId = c.req.param("id");
  const body: { sourceNodeId?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.sourceNodeId !== "string" || !body.sourceNodeId.trim()) {
    return c.json({ error: "source_node_id_required" },400);
  }

  const snapshot = await loadWorkspace(c.env.DB,projectId);
  if (!snapshot) return c.json({ error: "workspace_not_found" },404);

  const sourceNode = snapshot.nodes.find(
    (node): node is WorkspaceGenerationNode => node.id === body.sourceNodeId && node.type === "generation",
  );
  if (!sourceNode) return c.json({ error: "generation_node_not_found" },404);
  if (!sourceNode.prompt.trim()) return c.json({ error: "prompt_required" },400);
  if (sourceNode.jobIds.length) return c.json({ error: "generation_node_already_started" },409);

  if (sourceNode.generationKind === "video") {
    try {
      const rows = await startVideoGeneration(c.env,projectId,snapshot,sourceNode,new URL(c.req.url).origin);
      return c.json({ sourceNodeId: sourceNode.id,jobs: rows.map(jobDto) },202);
    } catch (error) {
      const code = error instanceof Error ? error.message : "video_generation_failed";
      const status = code === "video_provider_not_ready" ? 503 : 400;
      return c.json({ error: code },status);
    }
  }

  if (c.env.ENABLE_PAID_IMAGE_PROVIDER !== "true" || !c.env.POYO_API_KEY?.trim()) {
    return c.json({ error: "image_provider_not_ready" },503);
  }

  const { references,providerReferences,dna,identityPrompt,referenceTextPrompt } = await buildInputs(c.env,snapshot,sourceNode.id);
  const referenceUrls = await prepareWorkspaceImageReferences(c.env,providerReferences);
  const config = imageConfig(snapshot);
  const prompt = `${sourceNode.prompt.trim()}${referenceTextPrompt}${identityPrompt}`;
  const preflightId = crypto.randomUUID();
  const now = new Date().toISOString();
  const preflight: GenerationPreflightSnapshot = {
    version: 1,id: preflightId,projectId,sourceNodeId: sourceNode.id,kind: "image",prompt,
    controls: {
      composition: references.some((item) => item.role === "reference") ? "preserve" : "free",
      clothes: "free",
      scene: references.some((item) => item.role === "reference") ? "preserve" : "free",
      identity: dna ? "maju" : "free",
    },
    imageGenerationConfig: config,references,dna,ready: true,issues: [],provider: null,createdAt: now,
  };

  await c.env.DB.prepare(
    "INSERT INTO generation_preflights(id,project_id,source_node_id,kind,ready,snapshot_json,created_at) VALUES(?1,?2,?3,'image',1,?4,?5)",
  ).bind(preflightId,projectId,sourceNode.id,JSON.stringify(preflight),now).run();

  const jobIds: string[] = [];
  for (let index = 0; index < snapshot.settings.quantity; index += 1) {
    const jobId = crypto.randomUUID();
    const request: GenerationRequest = {
      version: 1,projectId,preflightId,sourceNodeId: sourceNode.id,kind: "image",prompt,preflight,imageGenerationConfig: config,
    };
    await c.env.DB.prepare(
      `INSERT INTO generation_jobs(
        id,project_id,preflight_id,source_node_id,kind,status,idempotency_key,request_json,provider_key,error_code,created_at
      ) VALUES(?1,?2,?3,?4,'image','queued',?5,?6,NULL,NULL,?7)`,
    ).bind(jobId,projectId,preflightId,sourceNode.id,`workspace:${sourceNode.id}:${preflightId}:${index}`,JSON.stringify(request),now).run();
    jobIds.push(jobId);

    try {
      const submitted = await submitWorkspaceImage(c.env,prompt,config,referenceUrls);
      await c.env.DB.prepare(
        "UPDATE generation_jobs SET status='running',provider_key=?2,provider_task_id=?3,started_at=?4 WHERE id=?1",
      ).bind(jobId,`poyo-${submitted.providerModel}`,submitted.taskId,new Date().toISOString()).run();
    } catch (error) {
      const code = error instanceof Error ? error.message.slice(0,300) : "generation_submit_failed";
      await c.env.DB.prepare(
        "UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1",
      ).bind(jobId,code,new Date().toISOString()).run();
    }
  }

  await patchGenerationNode(c.env.DB,projectId,sourceNode.id,{ status: "running",jobIds,errorCode: null });
  await updateAggregateStatus(c.env.DB,projectId,sourceNode.id,preflightId);

  const rows = (await c.env.DB.prepare(
    `SELECT id,project_id,preflight_id,source_node_id,kind,status,request_json,provider_key,provider_task_id,error_code,created_at,started_at,finished_at,cancel_requested
     FROM generation_jobs WHERE project_id=?1 AND source_node_id=?2 AND preflight_id=?3 ORDER BY created_at ASC`,
  ).bind(projectId,sourceNode.id,preflightId).all<JobRow>()).results ?? [];
  return c.json({ sourceNodeId: sourceNode.id,jobs: rows.map(jobDto) },202);
});

workspaceGenerationRoutes.get("/generation-jobs/:id", async (c) => {
  let row = await c.env.DB.prepare(
    `SELECT id,project_id,preflight_id,source_node_id,kind,status,request_json,provider_key,provider_task_id,error_code,created_at,started_at,finished_at,cancel_requested
     FROM generation_jobs WHERE id=?1`,
  ).bind(c.req.param("id")).first<JobRow>();
  if (!row) return c.json({ error: "job_not_found" },404);

  if (row.status === "running") {
    await refreshJob(c.env,row);
    row = await c.env.DB.prepare(
      `SELECT id,project_id,preflight_id,source_node_id,kind,status,request_json,provider_key,provider_task_id,error_code,created_at,started_at,finished_at,cancel_requested
       FROM generation_jobs WHERE id=?1`,
    ).bind(row.id).first<JobRow>();
    if (!row) return c.json({ error: "job_not_found" },404);
  }

  const result = await c.env.DB.prepare(
    `SELECT r.id,r.job_id,r.project_id,r.source_node_id,r.result_node_id,r.mime_type,r.size_bytes,r.width,r.height,r.created_at,
            la.id AS library_asset_id,
            la.duration_seconds AS duration_seconds
     FROM generation_results r
     LEFT JOIN library_assets la ON la.source_type='generated' AND la.source_ref=r.id
     WHERE r.job_id=?1`,
  ).bind(row.id).first<ResultRow & { library_asset_id: string | null; duration_seconds: number | null }>();

  return c.json({ job: jobDto(row),result: result ? resultDto(result) : null });
});

workspaceGenerationRoutes.get("/generation-results/:id/media", async (c) => {
  const row = await c.env.DB.prepare("SELECT r2_key,mime_type FROM generation_results WHERE id=?1")
    .bind(c.req.param("id")).first<{ r2_key: string; mime_type: string }>();
  if (!row) return c.json({ error: "result_not_found" },404);
  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "result_blob_not_found" },404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("content-type")) headers.set("content-type",row.mime_type);
  headers.set("cache-control","private, max-age=31536000, immutable");
  return new Response(object.body,{ headers });
});
