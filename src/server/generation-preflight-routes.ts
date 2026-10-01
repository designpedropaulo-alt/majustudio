import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard, type CanvasEdgeRole, type CanvasNode } from "../shared/canvas";
import type {
  GenerationDnaSnapshot,
  GenerationKind,
  GenerationPreflightIssue,
  GenerationPreflightSnapshot,
  GenerationPromptMentionSnapshot,
  GenerationReferenceSnapshot,
} from "../shared/generation";
import { DEFAULT_IMAGE_GENERATION_CONFIG } from "../shared/image-generation-config";
import { DEFAULT_MOTION_VIDEO_CONFIG } from "../shared/video-generation-config";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };
type CanvasRow = { board_json: string };
type MediaRow = {
  id: string;
  r2_key: string;
  mime_type: string;
  size_bytes: number;
  media_kind: "image" | "video";
  duration_seconds: number | null;
};
type DnaRow = {
  traits_json: string;
  rules_json: string;
  identity_board_asset_id: string | null;
};
type PreflightRow = { snapshot_json: string };

export const generationPreflightRoutes = new Hono<{ Bindings: Bindings }>();

async function projectExists(db: D1Database, projectId: string) {
  return !!(await db.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>());
}

async function readCanvas(db: D1Database, projectId: string): Promise<CanvasBoard | null> {
  const row = await db.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1").bind(projectId).first<CanvasRow>();
  if (!row) return null;
  try {
    return parseCanvasBoard(JSON.parse(row.board_json));
  } catch {
    return null;
  }
}

async function findMedia(db: D1Database, id: string, projectId: string): Promise<MediaRow | null> {
  const input = await db.prepare(
    `SELECT id,r2_key,mime_type,size_bytes,media_kind,duration_seconds FROM canvas_input_assets WHERE id=?1 AND project_id=?2`,
  ).bind(id, projectId).first<MediaRow>();
  if (input) return input;
  const result = await db.prepare(
    `SELECT id,r2_key,mime_type,size_bytes,
            CASE WHEN mime_type LIKE 'video/%' THEN 'video' ELSE 'image' END AS media_kind,
            NULL AS duration_seconds
     FROM generation_results WHERE id=?1 AND project_id=?2`,
  ).bind(id, projectId).first<MediaRow>();
  if (result) return result;
  const library = await db.prepare(
    `SELECT id,r2_key,mime_type,size_bytes,
            CASE WHEN kind='video' THEN 'video' ELSE 'image' END AS media_kind,
            NULL AS duration_seconds
     FROM library_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>();
  return library ?? null;
}

async function readDna(db: D1Database): Promise<GenerationDnaSnapshot | null> {
  const row = await db.prepare(
    `SELECT traits_json,rules_json,identity_board_asset_id FROM dna_profiles WHERE id='maju'`,
  ).first<DnaRow>();
  if (!row) return null;

  let traits: unknown = {};
  let rules: string[] = [];
  try { traits = JSON.parse(row.traits_json); } catch {}
  try {
    const parsed = JSON.parse(row.rules_json);
    if (Array.isArray(parsed)) rules = parsed.filter((item): item is string => typeof item === "string");
  } catch {}

  const authorityRows = await db.prepare(
    `SELECT group_key,asset_id FROM dna_authority_assets WHERE profile_id='maju' ORDER BY group_key,sort_order,created_at`,
  ).all<{ group_key: "face_close" | "expression_angle" | "full_body" | "back"; asset_id: string }>();
  const authorityAssetIds = { faceClose: [] as string[], expressionAngle: [] as string[], fullBody: [] as string[], back: [] as string[] };
  for (const item of authorityRows.results ?? []) {
    if (item.group_key === "face_close") authorityAssetIds.faceClose.push(item.asset_id);
    else if (item.group_key === "expression_angle") authorityAssetIds.expressionAngle.push(item.asset_id);
    else if (item.group_key === "full_body") authorityAssetIds.fullBody.push(item.asset_id);
    else if (item.group_key === "back") authorityAssetIds.back.push(item.asset_id);
  }

  return { profileId: "maju", traits, rules, identityBoardAssetId: row.identity_board_asset_id, authorityAssetIds };
}

function generationKind(node: CanvasNode): GenerationKind | null {
  if (node.kind === "image" || node.kind === "video_replicate" || node.kind === "video_animate") return node.kind;
  return null;
}

function hasConnectedDna(board: CanvasBoard, targetId: string) {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  return board.edges.some((edge) => edge.target === targetId && edge.role === "identity" && nodes.get(edge.source)?.kind === "dna");
}

function promptFor(board: CanvasBoard, target: CanvasNode) {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const parts = [target.text.trim()].filter(Boolean);
  for (const edge of board.edges) {
    if (edge.target !== target.id || edge.role !== "prompt") continue;
    const source = nodes.get(edge.source);
    if (source?.text.trim()) parts.push(source.text.trim());
  }
  return parts.join("\n\n").trim();
}

export function resolvePromptMentions(
  board: CanvasBoard,
  target: CanvasNode,
  issues: GenerationPreflightIssue[],
): { text: string; mentions: GenerationPromptMentionSnapshot[] } {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  let text = target.text;
  const mentions: GenerationPromptMentionSnapshot[] = [];

  for (const mention of target.promptMentions ?? []) {
    const token = `@${mention.label}`;
    if (!text.includes(token)) continue;

    const edge = board.edges.find((candidate) => candidate.target === target.id && candidate.source === mention.sourceNodeId);
    const source = nodes.get(mention.sourceNodeId);
    if (!edge || !source) {
      issues.push({
        code: "prompt_mention_not_connected",
        message: `A menção ${token} não aponta mais para um node conectado. Reconecte ou remova a menção.`,
        nodeId: mention.sourceNodeId,
        assetId: mention.assetId,
      });
      continue;
    }

    const currentAssetId = source.assetId ?? null;
    mentions.push({
      token,
      label: source.title.trim() || mention.label,
      sourceNodeId: source.id,
      sourceKind: source.kind,
      role: edge.role,
      assetId: currentAssetId,
    });

    const semantic = source.kind === "dna"
      ? `DNA conectado "${source.title}" (identidade)`
      : `referência conectada "${source.title}" (papel: ${edge.role})`;
    text = text.split(token).join(semantic);
  }

  return { text, mentions };
}

function rawReferences(board: CanvasBoard, target: CanvasNode) {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const refs: Array<{ node: CanvasNode; role: CanvasEdgeRole; assetId: string | null; text: string | null; name: string }> = [];

  for (const edge of board.edges) {
    if (edge.target !== target.id || ["prompt", "identity", "result"].includes(edge.role)) continue;
    const source = nodes.get(edge.source);
    if (!source) continue;

    if (edge.role === "batch" && (source.kind === "reference_batch" || source.kind === "result_batch")) {
      if (source.kind === "reference_batch") {
        for (const item of source.referenceItems ?? []) {
          refs.push({ node: source, role: item.role, assetId: item.assetId || null, text: item.instruction?.trim() || null, name: item.name || source.title });
        }
      } else {
        for (const item of source.resultItems ?? []) {
          refs.push({ node: source, role: "reference", assetId: item.assetId || null, text: null, name: item.name || source.title });
        }
      }
      continue;
    }

    refs.push({
      node: source,
      role: edge.role,
      assetId: source.assetId ?? null,
      text: source.text.trim() || null,
      name: source.title,
    });
  }
  return refs;
}

async function validateAsset(env: Bindings, assetId: string, projectId: string, issues: GenerationPreflightIssue[], nodeId?: string) {
  const media = await findMedia(env.DB, assetId, projectId);
  if (!media) {
    issues.push({ code: "asset_not_found", message: "Uma referência conectada não existe mais no Studio.", assetId, nodeId });
    return null;
  }
  const object = await env.MEDIA.head(media.r2_key);
  if (!object) {
    issues.push({ code: "asset_blob_not_found", message: "Uma referência existe no banco, mas o arquivo não está no armazenamento.", assetId, nodeId });
    return null;
  }
  return media;
}

async function buildPreflight(env: Bindings, projectId: string, sourceNodeId: string): Promise<GenerationPreflightSnapshot> {
  const board = await readCanvas(env.DB, projectId);
  if (!board) throw new Error("canvas_not_saved");
  const source = board.nodes.find((node) => node.id === sourceNodeId);
  if (!source) throw new Error("source_node_not_found");
  const kind = generationKind(source);
  if (!kind) throw new Error("source_node_not_generatable");

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const issues: GenerationPreflightIssue[] = [];
  const references: GenerationReferenceSnapshot[] = [];
  const raw = rawReferences(board, source);

  for (const reference of raw) {
    const media = reference.assetId ? await validateAsset(env, reference.assetId, projectId, issues, reference.node.id) : null;
    references.push({
      sourceNodeId: reference.node.id,
      sourceKind: reference.node.kind,
      role: reference.role,
      assetId: reference.assetId,
      text: reference.text,
      name: reference.name,
      mediaKind: media?.media_kind ?? null,
      mimeType: media?.mime_type ?? null,
      sizeBytes: media?.size_bytes ?? null,
      durationSeconds: media?.duration_seconds ?? null,
    });
  }

  const usesDna = source.identity === "maju" || hasConnectedDna(board, source.id);
  const dna = usesDna ? await readDna(env.DB) : null;
  if (usesDna && !dna) {
    issues.push({ code: "dna_profile_missing", message: "O bloco DNA MAJU está conectado, mas o perfil canônico não foi encontrado." });
  }

  if (dna && !dna.identityBoardAssetId && !Object.values(dna.authorityAssetIds).some((ids) => ids.length > 0)) {
    issues.push({ code: "dna_identity_reference_missing", message: "O DNA MAJU está ativo, mas não possui nenhuma imagem canônica utilizável." });
  }

  const mentionResolution = resolvePromptMentions(board, source, issues);
  const direction = promptFor(board, { ...source, text: mentionResolution.text });
  if (kind === "image" && !direction && !references.length && !dna) {
    issues.push({ code: "image_input_required", message: "A geração de imagem precisa de direção, referência ou DNA conectado." });
  }
  if (kind === "image" && dna) {
    const canonicalIds = [
      dna.identityBoardAssetId,
      ...dna.authorityAssetIds.faceClose,
      ...dna.authorityAssetIds.expressionAngle,
      ...dna.authorityAssetIds.fullBody,
      ...dna.authorityAssetIds.back,
    ].filter((id): id is string => !!id);
    for (const [index, assetId] of [...new Set(canonicalIds)].entries()) {
      const media = await validateAsset(env, assetId, projectId, issues);
      if (media?.media_kind !== "image") continue;
      references.unshift({
        sourceNodeId: "maju", sourceKind: "dna", role: "identity", assetId, text: null,
        name: index === 0 && assetId === dna.identityBoardAssetId ? "Identity Board canônica" : "Referência canônica MAJU",
        mediaKind: media.media_kind, mimeType: media.mime_type, sizeBytes: media.size_bytes, durationSeconds: null,
      });
    }
  }

  const imageReferences = references.filter((reference, index, all) => reference.mediaKind === "image" && !!reference.assetId && all.findIndex((candidate) => candidate.mediaKind === "image" && candidate.assetId === reference.assetId) === index);
  if (kind === "image" && imageReferences.length > 10) {
    issues.push({ code: "image_reference_limit_exceeded", message: "O fluxo permite até 10 imagens de referência por geração." });
  }

  const imageGenerationConfig = kind === "image" ? (source.imageGenerationConfig ?? DEFAULT_IMAGE_GENERATION_CONFIG) : undefined;
  const videoGenerationConfig = kind === "video_replicate" ? (source.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG) : undefined;
  const imageDirection = kind === "image" ? [
    direction,
    `Controles do Canvas: composição ${source.composition}; roupa ${source.clothes}; cenário ${source.scene}; identidade ${usesDna ? "MAJU canônica" : "livre"}.`,
    dna ? `Identidade canônica MAJU (siga estas características e regras):\n${JSON.stringify({ traits: dna.traits, rules: dna.rules })}` : "",
    imageReferences.map((reference, index) => `Referência ${index + 1} (${reference.name}; papel: ${reference.role})${reference.text ? `: ${reference.text}` : "."}`).join("\n"),
  ].filter(Boolean).join("\n\n").trim() : direction;

  let finalPrompt = imageDirection;
  if (kind === "video_replicate") {
    const sourceVideo = references.find((ref) => ref.role === "source");
    const anchor = references.find((ref) => ref.role === "anchor");
    if (!sourceVideo?.assetId) {
      issues.push({ code: "video_source_required", message: "Conecte um vídeo fonte ao bloco Replicar." });
    } else if (sourceVideo.mediaKind !== "video") {
      issues.push({ code: "video_source_must_be_video", message: "A fonte do bloco Replicar precisa ser um vídeo válido.", assetId: sourceVideo.assetId });
    } else {
      const duration = sourceVideo.durationSeconds;
      if (duration == null) issues.push({ code: "video_duration_required", message: "Não foi possível confirmar a duração do vídeo fonte.", assetId: sourceVideo.assetId });
      else {
        if (duration < 3) issues.push({ code: "video_too_short", message: "O Motion Transfer precisa de um vídeo com pelo menos 3 segundos.", assetId: sourceVideo.assetId });
        const maxDuration = videoGenerationConfig?.characterOrientation === "image" ? 10 : 30;
        if (duration > maxDuration) issues.push({ code: "video_too_long", message: `Com orientação ${videoGenerationConfig?.characterOrientation === "image" ? "pela imagem" : "pelo vídeo"}, use um vídeo de até ${maxDuration} segundos.`, assetId: sourceVideo.assetId });
      }
      if ((sourceVideo.sizeBytes ?? 0) > 40 * 1024 * 1024) issues.push({ code: "video_source_too_large", message: "Para o processamento seguro no Studio, use um vídeo fonte de até 40 MB.", assetId: sourceVideo.assetId });
    }
    if (!anchor?.assetId) {
      issues.push({ code: "video_anchor_required", message: "Conecte uma imagem da MAJU ao bloco Replicar como Âncora." });
    } else if (anchor.mediaKind !== "image") {
      issues.push({ code: "video_anchor_must_be_image", message: "A âncora do Motion Transfer precisa ser uma imagem válida.", assetId: anchor.assetId });
    }
    finalPrompt = [
      direction || "Transfira fielmente o movimento do vídeo de referência para a personagem da imagem âncora.",
      dna ? `Preserve a identidade canônica MAJU e não redesenhe rosto, corpo ou cabelo. Regras: ${JSON.stringify(dna.rules)}` : "Preserve fielmente a identidade e aparência da imagem âncora.",
      "Preserve o movimento, ritmo corporal e timing do vídeo fonte. Evite alterar proporções corporais ou inventar acessórios.",
    ].filter(Boolean).join("\n\n");
  }

  if (kind === "video_animate") {
    const anchor = references.find((ref) => ref.role === "anchor" || ref.role === "source");
    if (!anchor?.assetId) issues.push({ code: "video_anchor_required", message: "Conecte uma imagem ao bloco Animar." });
    else if (anchor.mediaKind !== "image") issues.push({ code: "video_anchor_must_be_image", message: "O bloco Animar precisa receber uma imagem válida.", assetId: anchor.assetId });
  }

  return {
    version: 1,
    id,
    projectId,
    sourceNodeId,
    kind,
    prompt: finalPrompt,
    promptMentions: mentionResolution.mentions,
    controls: {
      composition: source.composition,
      clothes: source.clothes,
      scene: source.scene,
      identity: usesDna ? "maju" : "free",
    },
    imageGenerationConfig,
    videoGenerationConfig,
    references,
    dna,
    ready: issues.length === 0,
    issues,
    provider: null,
    createdAt,
  };
}

generationPreflightRoutes.post("/generation-preflights", async (c) => {
  const body: { projectId?: unknown; sourceNodeId?: unknown } = await c.req.json().catch(() => ({}));
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sourceNodeId = typeof body.sourceNodeId === "string" ? body.sourceNodeId.trim() : "";
  if (!projectId || !sourceNodeId) return c.json({ error: "invalid_preflight_request" }, 400);
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);

  try {
    const preflight = await buildPreflight(c.env, projectId, sourceNodeId);
    await c.env.DB.prepare(
      `INSERT INTO generation_preflights(id,project_id,source_node_id,kind,ready,snapshot_json,created_at)
       VALUES(?1,?2,?3,?4,?5,?6,?7)`,
    ).bind(preflight.id, preflight.projectId, preflight.sourceNodeId, preflight.kind, preflight.ready ? 1 : 0, JSON.stringify(preflight), preflight.createdAt).run();
    return c.json({ preflight }, preflight.ready ? 201 : 422);
  } catch (error) {
    const code = error instanceof Error ? error.message : "preflight_failed";
    const status = code === "canvas_not_saved" ? 409 : code === "source_node_not_found" ? 404 : 400;
    return c.json({ error: code }, status);
  }
});

generationPreflightRoutes.get("/generation-preflights/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT snapshot_json FROM generation_preflights WHERE id=?1")
    .bind(c.req.param("id")).first<PreflightRow>();
  if (!row) return c.json({ error: "preflight_not_found" }, 404);
  try {
    return c.json({ preflight: JSON.parse(row.snapshot_json) as GenerationPreflightSnapshot });
  } catch {
    return c.json({ error: "preflight_corrupt" }, 500);
  }
});
