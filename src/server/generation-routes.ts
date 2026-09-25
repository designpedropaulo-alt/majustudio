import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../shared/canvas";
import {
  buildGenerationRequests,
  normalizeGenerationProgress,
  type GenerationDnaSnapshot,
  type GenerationItem,
  type GenerationItemRequest,
  type GenerationRun,
  type GenerationRunRequest,
  type GenerationStatus,
} from "../shared/generation";
import { quoteVideo, type VideoEngine, type VideoMode, type VideoQuote } from "../shared/video";
import { PoyoProvider } from "./poyo";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  MAJUSTUDIO_AGENT_TOKEN?: string;
  POYO_API_KEY?: string;
  MAJUSTUDIO_PROVIDER_MEDIA_SECRET?: string;
};

type CanvasRow = { board_json: string };
type DnaRow = {
  traits_json: string;
  rules_json: string;
  identity_board_asset_id: string | null;
};
type DnaAuthorityIdRow = {
  group_key: "face_close" | "expression_angle" | "full_body" | "back";
  asset_id: string;
};
type RunRow = {
  id: string; project_id: string; source_node_id: string; kind: GenerationRun["kind"]; engine: GenerationRun["engine"];
  status: GenerationStatus; progress: number; stage: string; request_json: string; item_count: number; completed_count: number;
  failed_count: number; estimated_credits: number | null; actual_credits: number | null; error_code: string | null;
  error_message: string | null; created_at: string; updated_at: string; completed_at: string | null;
};
type ItemRow = {
  id: string; run_id: string; ordinal: number; status: GenerationStatus; progress: number; stage: string; request_json: string;
  result_asset_id: string | null; result_input_asset_id: string | null; provider_job_id: string | null;
  estimated_credits: number | null; actual_credits: number | null; error_code: string | null; error_message: string | null;
  agent_id: string | null; claimed_at: string | null; created_at: string; updated_at: string; completed_at: string | null;
};
type HeartbeatRow = { id: string; state: string; detail: string | null; last_seen_at: string };
type MediaRow = {
  id: string;
  r2_key: string;
  mime_type: string;
  media_kind: "image" | "video";
  duration_seconds: number | null;
};

type RouteContext = { env: Bindings; req: { url: string } };

export const generationRoutes = new Hono<{ Bindings: Bindings }>();
const PROVIDER_MEDIA_TTL_SECONDS = 2 * 60 * 60;

function requireAgent(c: { req: { header(name: string): string | undefined }; env: Bindings }) {
  const auth = c.req.header("Authorization");
  return !!auth && !!c.env.MAJUSTUDIO_AGENT_TOKEN && auth === `Bearer ${c.env.MAJUSTUDIO_AGENT_TOKEN}`;
}

async function projectExists(db: D1Database, projectId: string) {
  return !!(await db.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>());
}

async function readCanvas(db: D1Database, projectId: string): Promise<CanvasBoard | null> {
  const row = await db.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1").bind(projectId).first<CanvasRow>();
  if (!row) return null;
  try { return parseCanvasBoard(JSON.parse(row.board_json)); } catch { return null; }
}

async function readDnaSnapshot(db: D1Database): Promise<GenerationDnaSnapshot | null> {
  const row = await db.prepare(
    `SELECT traits_json,rules_json,identity_board_asset_id
     FROM dna_profiles WHERE id='maju'`,
  ).first<DnaRow>();
  if (!row) return null;

  const authorityResult = await db.prepare(
    `SELECT group_key,asset_id
     FROM dna_authority_assets
     WHERE profile_id='maju'
     ORDER BY group_key ASC,sort_order ASC,created_at ASC`,
  ).all<DnaAuthorityIdRow>();

  const authorityAssetIds: GenerationDnaSnapshot["authorityAssetIds"] = {
    identityBoard: row.identity_board_asset_id,
    faceClose: [],
    expressionAngle: [],
    fullBody: [],
    back: [],
  };
  for (const authority of authorityResult.results ?? []) {
    if (authority.group_key === "face_close") authorityAssetIds.faceClose.push(authority.asset_id);
    else if (authority.group_key === "expression_angle") authorityAssetIds.expressionAngle.push(authority.asset_id);
    else if (authority.group_key === "full_body") authorityAssetIds.fullBody.push(authority.asset_id);
    else if (authority.group_key === "back") authorityAssetIds.back.push(authority.asset_id);
  }

  const rules = JSON.parse(row.rules_json);
  return {
    profileId: "maju",
    traits: JSON.parse(row.traits_json),
    rules: Array.isArray(rules) ? rules.filter((item): item is string => typeof item === "string") : [],
    authorityAssetIds,
  };
}

async function findMedia(db: D1Database, id: string): Promise<MediaRow | null> {
  const input = await db.prepare(
    `SELECT id,r2_key,mime_type,media_kind,duration_seconds FROM canvas_input_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>();
  if (input) return input;
  const library = await db.prepare(
    `SELECT id,r2_key,mime_type,CASE WHEN kind='video' THEN 'video' ELSE 'image' END AS media_kind,NULL AS duration_seconds
     FROM library_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>();
  return library ?? null;
}

function toItem(row: ItemRow): GenerationItem {
  return {
    id: row.id, runId: row.run_id, ordinal: row.ordinal, status: row.status, progress: row.progress, stage: row.stage,
    request: JSON.parse(row.request_json) as GenerationItemRequest, resultAssetId: row.result_asset_id,
    providerJobId: row.provider_job_id, estimatedCredits: row.estimated_credits, actualCredits: row.actual_credits,
    errorCode: row.error_code, errorMessage: row.error_message, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
  };
}

async function loadRun(db: D1Database, runId: string): Promise<GenerationRun | null> {
  const row = await db.prepare("SELECT * FROM generation_runs WHERE id=?1").bind(runId).first<RunRow>();
  if (!row) return null;
  const itemResult = await db.prepare("SELECT * FROM generation_items WHERE run_id=?1 ORDER BY ordinal ASC").bind(runId).all<ItemRow>();
  return {
    id: row.id, projectId: row.project_id, sourceNodeId: row.source_node_id, kind: row.kind, engine: row.engine,
    status: row.status, progress: row.progress, stage: row.stage, request: JSON.parse(row.request_json) as GenerationRunRequest,
    itemCount: row.item_count, completedCount: row.completed_count, failedCount: row.failed_count,
    estimatedCredits: row.estimated_credits, actualCredits: row.actual_credits, errorCode: row.error_code, errorMessage: row.error_message,
    createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
    items: (itemResult.results ?? []).map(toItem),
  };
}

async function refreshRun(db: D1Database, runId: string) {
  const result = await db.prepare("SELECT * FROM generation_items WHERE run_id=?1 ORDER BY ordinal ASC").bind(runId).all<ItemRow>();
  const items = result.results ?? [];
  if (!items.length) return;
  const completed = items.filter((item) => item.status === "completed").length;
  const failed = items.filter((item) => item.status === "failed").length;
  const active = items.filter((item) => ["claimed", "running"].includes(item.status)).length;
  const pending = items.filter((item) => item.status === "pending").length;
  const progress = Math.round(items.reduce((sum, item) => sum + item.progress, 0) / items.length);
  const terminal = completed + failed === items.length;
  let status: GenerationStatus = pending === items.length ? "pending" : active > 0 || pending > 0 ? "running" : "failed";
  let stage = pending === items.length ? "Na fila" : `${completed + failed}/${items.length} etapas concluídas`;
  let completedAt: string | null = null;
  if (terminal) {
    status = failed === 0 ? "completed" : completed > 0 ? "partial" : "failed";
    stage = failed === 0 ? "Concluído" : completed > 0 ? `Concluído com ${failed} falha(s)` : "Falhou";
    completedAt = new Date().toISOString();
  }
  const billable = items.filter((item) => (JSON.parse(item.request_json) as GenerationItemRequest).video != null);
  const estimatedValues = billable.map((item) => item.estimated_credits).filter((value): value is number => typeof value === "number");
  const actualValues = billable.map((item) => item.actual_credits).filter((value): value is number => typeof value === "number");
  const estimatedCredits = billable.length && estimatedValues.length === billable.length ? estimatedValues.reduce((sum, value) => sum + value, 0) : null;
  const actualCredits = actualValues.length ? actualValues.reduce((sum, value) => sum + value, 0) : null;
  const now = new Date().toISOString();
  await db.prepare(
    `UPDATE generation_runs SET status=?1,progress=?2,stage=?3,completed_count=?4,failed_count=?5,
     estimated_credits=?6,actual_credits=?7,updated_at=?8,completed_at=?9 WHERE id=?10`,
  ).bind(status, terminal && status === "completed" ? 100 : progress, stage, completed, failed, estimatedCredits, actualCredits, now, completedAt, runId).run();
}

async function failItem(db: D1Database, itemId: string, code: string, message: string) {
  const now = new Date().toISOString();
  const row = await db.prepare("SELECT run_id FROM generation_items WHERE id=?1").bind(itemId).first<{ run_id: string }>();
  if (!row) return;
  await db.prepare(
    `UPDATE generation_items SET status='failed',progress=0,stage='Falhou',error_code=?1,error_message=?2,updated_at=?3,completed_at=?3 WHERE id=?4`,
  ).bind(code.slice(0, 120), message.slice(0, 2000), now, itemId).run();
  await refreshRun(db, row.run_id);
}

async function expireStaleImageItems(db: D1Database) {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const stale = await db.prepare(
    `SELECT id FROM generation_items
     WHERE status IN ('claimed','running') AND updated_at < ?1 AND json_extract(request_json,'$.engine')='chatgpt'`,
  ).bind(cutoff).all<{ id: string }>();
  for (const item of stale.results ?? []) await failItem(db, item.id, "agent_stale", "Geração interrompida porque o Agent deixou de responder.");
}

async function videoQuoteFromRequest(db: D1Database, body: Record<string, unknown>) {
  const mode = body.mode === "video_replicate" || body.mode === "video_animate" ? body.mode as VideoMode : null;
  const engine = body.engine === "kling" || body.engine === "seed" ? body.engine as VideoEngine : null;
  if (!mode || !engine) throw new Error("invalid_video_quote");
  let durationSeconds = Number(body.durationSeconds);
  if (mode === "video_replicate") {
    const sourceAssetId = typeof body.sourceAssetId === "string" ? body.sourceAssetId.trim() : "";
    if (!sourceAssetId) throw new Error("video_source_required");
    const source = await findMedia(db, sourceAssetId);
    if (!source || source.media_kind !== "video" || source.duration_seconds == null) throw new Error("validated_video_source_required");
    durationSeconds = source.duration_seconds;
  }
  return quoteVideo({ mode, engine, durationSeconds });
}

function findIncomingAsset(board: CanvasBoard, targetId: string, roles: string[]) {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  for (const edge of board.edges) {
    if (edge.target !== targetId || !roles.includes(edge.role)) continue;
    const node = nodes.get(edge.source);
    if (node?.assetId) return node.assetId;
  }
  return null;
}

async function prepareVideoNode(env: Bindings, board: CanvasBoard, sourceNode: CanvasNode) {
  const node = { ...sourceNode };
  let quote: VideoQuote;
  if (node.kind === "video_replicate") {
    const sourceAssetId = findIncomingAsset(board, node.id, ["source"]);
    if (!sourceAssetId) throw new Error("video_source_required");
    const source = await findMedia(env.DB, sourceAssetId);
    if (!source || source.media_kind !== "video" || source.duration_seconds == null) throw new Error("validated_video_source_required");
    const manualAnchorId = findIncomingAsset(board, node.id, ["anchor"]);
    if (manualAnchorId) {
      const anchor = await findMedia(env.DB, manualAnchorId);
      if (!anchor || anchor.media_kind !== "image") throw new Error("video_anchor_must_be_image");
    }
    quote = quoteVideo({ mode: "video_replicate", engine: node.videoEngine ?? "kling", durationSeconds: source.duration_seconds });
  } else if (node.kind === "video_animate") {
    const anchorAssetId = findIncomingAsset(board, node.id, ["anchor", "source"]);
    if (!anchorAssetId) throw new Error("video_anchor_required");
    const anchor = await findMedia(env.DB, anchorAssetId);
    if (!anchor || anchor.media_kind !== "image") throw new Error("video_anchor_must_be_image");
    quote = quoteVideo({ mode: "video_animate", engine: node.videoEngine ?? "kling", durationSeconds: node.videoDurationSeconds ?? 5 });
  } else {
    throw new Error("source_node_not_video");
  }
  if (!env.POYO_API_KEY) throw new Error("POYO_API_KEY_not_configured");
  if (!env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET) throw new Error("provider_media_secret_not_configured");
  const balance = await new PoyoProvider(env.POYO_API_KEY).getBalance();
  if (balance == null) throw new Error("poyo_balance_unavailable");
  if (balance < quote.estimatedCredits) throw new Error(`poyo_insufficient_credits:${balance}:${quote.estimatedCredits}`);
  node.videoDurationSeconds = quote.durationSeconds;
  node.estimatedCredits = quote.estimatedCredits;
  return { node, quote, balance };
}

function base64Url(bytes: ArrayBuffer) {
  let text = "";
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hmac(secret: string, payload: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64Url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}

async function signedMediaUrl(requestUrl: string, secret: string, assetId: string) {
  const exp = Math.floor(Date.now() / 1000) + PROVIDER_MEDIA_TTL_SECONDS;
  const sig = await hmac(secret, `${assetId}:${exp}`);
  return `${new URL(requestUrl).origin}/api/provider-media/${encodeURIComponent(assetId)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

async function verifyMediaSignature(secret: string, assetId: string, expRaw: string | undefined, sig: string | undefined) {
  const exp = Number(expRaw);
  const now = Math.floor(Date.now() / 1000);
  if (!sig || !Number.isFinite(exp) || exp < now || exp > now + PROVIDER_MEDIA_TTL_SECONDS + 60) return false;
  return sig === await hmac(secret, `${assetId}:${exp}`);
}

async function saveProviderVideo(env: Bindings, item: ItemRow, fileUrl: string) {
  if (item.result_asset_id) return item.result_asset_id;
  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error(`provider_result_download_failed:${response.status}`);
  const buffer = await response.arrayBuffer();
  if (!buffer.byteLength) throw new Error("provider_result_empty");
  const assetId = crypto.randomUUID();
  const mimeType = response.headers.get("content-type")?.split(";", 1)[0] || "video/mp4";
  const key = `library/video/${assetId}.mp4`;
  const now = new Date().toISOString();
  await env.MEDIA.put(key, buffer, { httpMetadata: { contentType: mimeType } });
  try {
    await env.DB.prepare(
      `INSERT INTO library_assets(id,name,kind,identity_variant,mime_type,size_bytes,r2_key,created_at)
       VALUES(?1,?2,'video',NULL,?3,?4,?5,?6)`,
    ).bind(assetId, `MAJU-video-${item.run_id}`, mimeType, buffer.byteLength, key, now).run();
  } catch (error) {
    await env.MEDIA.delete(key);
    throw error;
  }
  return assetId;
}

function providerPrompt(request: GenerationItemRequest) {
  if (request.kind === "video_replicate") {
    return [
      "Use the supplied MAJU anchor image as the character identity and appearance authority.",
      "Follow the reference video motion, timing, gestures, body movement and camera behavior as closely as the model allows.",
      "Preserve natural MAJU identity and realistic anatomy. Do not redesign the character.",
      request.prompt,
    ].filter(Boolean).join(" ");
  }
  return [
    "Animate the supplied MAJU image naturally while preserving facial identity, body proportions, clothing and scene continuity.",
    request.prompt,
  ].filter(Boolean).join(" ");
}

async function syncVideoItems(context: RouteContext, runId: string) {
  const { env } = context;
  const result = await env.DB.prepare("SELECT * FROM generation_items WHERE run_id=?1 ORDER BY ordinal ASC").bind(runId).all<ItemRow>();
  const rows = result.results ?? [];
  const byOrdinal = new Map(rows.map((row) => [row.ordinal, row]));
  const provider = new PoyoProvider(env.POYO_API_KEY);
  const secret = env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET;
  if (!secret) throw new Error("provider_media_secret_not_configured");

  for (const original of rows) {
    let item = await env.DB.prepare("SELECT * FROM generation_items WHERE id=?1").bind(original.id).first<ItemRow>();
    if (!item) continue;
    const request = JSON.parse(item.request_json) as GenerationItemRequest;
    if (!request.video || request.purpose !== "output") continue;

    const dependency = request.dependsOnOrdinal == null ? null : byOrdinal.get(request.dependsOnOrdinal) ?? null;
    if (dependency?.status === "failed") {
      await failItem(env.DB, item.id, "video_anchor_failed", "A criação automática da âncora falhou. Nenhuma geração de vídeo foi enviada à PoYo.");
      continue;
    }
    if (dependency && dependency.status !== "completed") continue;

    if (item.status === "pending" && !item.provider_job_id) {
      const anchorAssetId = request.video.anchorAssetId || dependency?.result_input_asset_id || dependency?.result_asset_id || null;
      const sourceVideoAssetId = request.video.sourceVideoAssetId;
      if (!anchorAssetId) {
        await failItem(env.DB, item.id, "video_anchor_missing", "A âncora do vídeo não está disponível.");
        continue;
      }
      const quote = quoteVideo({ mode: request.kind as VideoMode, engine: request.video.engine, durationSeconds: request.video.durationSeconds });
      const claimed = await env.DB.prepare(
        `UPDATE generation_items SET status='running',progress=35,stage='Validando saldo PoYo',updated_at=?1
         WHERE id=?2 AND status='pending' AND provider_job_id IS NULL`,
      ).bind(new Date().toISOString(), item.id).run();
      if (!claimed.meta.changes) continue;
      try {
        const balance = await provider.getBalance();
        if (balance == null) throw new Error("poyo_balance_unavailable");
        if (balance < quote.estimatedCredits) throw new Error(`poyo_insufficient_credits:${balance}:${quote.estimatedCredits}`);
        const anchorUrl = await signedMediaUrl(context.req.url, secret, anchorAssetId);
        const sourceVideoUrl = sourceVideoAssetId ? await signedMediaUrl(context.req.url, secret, sourceVideoAssetId) : null;
        const task = await provider.submit({ quote, prompt: providerPrompt(request), anchorUrl, sourceVideoUrl });
        if (!task.id) throw new Error("poyo_task_id_missing");
        await env.DB.prepare(
          `UPDATE generation_items SET provider_job_id=?1,progress=?2,stage='Gerando vídeo na PoYo',estimated_credits=?3,updated_at=?4 WHERE id=?5`,
        ).bind(task.id, Math.max(40, task.progress), quote.estimatedCredits, new Date().toISOString(), item.id).run();
      } catch (error) {
        await failItem(env.DB, item.id, "poyo_submit_failed", error instanceof Error ? error.message : "Falha ao enviar para a PoYo.");
        continue;
      }
      item = await env.DB.prepare("SELECT * FROM generation_items WHERE id=?1").bind(item.id).first<ItemRow>();
      if (!item) continue;
    }

    if (item.status === "running" && item.provider_job_id) {
      try {
        const task = await provider.getTask(item.provider_job_id);
        if (task.status === "failed") {
          await failItem(env.DB, item.id, "poyo_generation_failed", task.error || "A PoYo informou falha na geração.");
          continue;
        }
        if (task.status === "succeeded") {
          const videoFile = task.files.find((file) => !file.type || file.type.includes("video")) ?? task.files[0];
          if (!videoFile) throw new Error("poyo_result_missing");
          const assetId = await saveProviderVideo(env, item, videoFile.url);
          const now = new Date().toISOString();
          await env.DB.prepare(
            `UPDATE generation_items SET status='completed',progress=100,stage='Concluído',result_asset_id=?1,actual_credits=?2,
             error_code=NULL,error_message=NULL,updated_at=?3,completed_at=?3 WHERE id=?4`,
          ).bind(assetId, task.creditsAmount, now, item.id).run();
        } else {
          await env.DB.prepare(
            `UPDATE generation_items SET progress=?1,stage='Gerando vídeo na PoYo',actual_credits=COALESCE(?2,actual_credits),updated_at=?3 WHERE id=?4`,
          ).bind(Math.max(40, Math.min(95, task.progress)), task.creditsAmount, new Date().toISOString(), item.id).run();
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Falha ao consultar a PoYo.";
        await env.DB.prepare("UPDATE generation_items SET stage=?1,updated_at=?2 WHERE id=?3")
          .bind(`PoYo: ${message}`.slice(0, 160), new Date().toISOString(), item.id).run();
      }
    }
  }
  await refreshRun(env.DB, runId);
}

// Canvas persistence
generationRoutes.get("/projects/:id/canvas", async (c) => {
  const id = c.req.param("id");
  if (!(await projectExists(c.env.DB, id))) return c.json({ error: "project_not_found" }, 404);
  return c.json({ board: await readCanvas(c.env.DB, id) });
});

generationRoutes.put("/projects/:id/canvas", async (c) => {
  const id = c.req.param("id");
  if (!(await projectExists(c.env.DB, id))) return c.json({ error: "project_not_found" }, 404);
  const body: { board?: unknown } = await c.req.json().catch(() => ({}));
  const board = parseCanvasBoard(body.board);
  if (!board) return c.json({ error: "invalid_canvas_board" }, 400);
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO project_canvases(project_id,board_json,version,updated_at) VALUES(?1,?2,2,?3)
     ON CONFLICT(project_id) DO UPDATE SET board_json=excluded.board_json,version=2,updated_at=excluded.updated_at`,
  ).bind(id, JSON.stringify(board), now).run();
  return c.json({ ok: true, board, updatedAt: now });
});

generationRoutes.post("/video-quote", async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  try { return c.json({ quote: await videoQuoteFromRequest(c.env.DB, body) }); }
  catch (error) { return c.json({ error: error instanceof Error ? error.message : "video_quote_failed" }, 422); }
});

generationRoutes.get("/video-balance", async (c) => {
  try { return c.json({ provider: "poyo", credits: await new PoyoProvider(c.env.POYO_API_KEY).getBalance() }); }
  catch (error) { return c.json({ provider: "poyo", credits: null, error: error instanceof Error ? error.message : "balance_failed" }, 502); }
});

generationRoutes.get("/provider-media/:id", async (c) => {
  const secret = c.env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET;
  if (!secret) return c.text("Unavailable", 503);
  const id = c.req.param("id");
  if (!(await verifyMediaSignature(secret, id, c.req.query("exp"), c.req.query("sig")))) return c.text("Forbidden", 403);
  const media = await findMedia(c.env.DB, id);
  if (!media) return c.text("Not found", 404);
  const object = await c.env.MEDIA.get(media.r2_key);
  if (!object) return c.text("Not found", 404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) headers.set("Content-Type", media.mime_type);
  headers.set("Cache-Control", "private, max-age=600");
  return new Response(object.body, { headers });
});

generationRoutes.post("/generation-runs", async (c) => {
  const body: { projectId?: unknown; sourceNodeId?: unknown } = await c.req.json().catch(() => ({}));
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sourceNodeId = typeof body.sourceNodeId === "string" ? body.sourceNodeId.trim() : "";
  if (!projectId || !sourceNodeId) return c.json({ error: "invalid_generation_request" }, 400);
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);
  const board = await readCanvas(c.env.DB, projectId);
  if (!board) return c.json({ error: "canvas_not_saved" }, 409);
  const rawNode = board.nodes.find((node) => node.id === sourceNodeId);
  if (!rawNode) return c.json({ error: "source_node_not_found" }, 404);
  if (!["image", "video_replicate", "video_animate"].includes(rawNode.kind)) return c.json({ error: "source_node_not_generatable" }, 400);

  let sourceNode = rawNode;
  let quote: VideoQuote | null = null;
  let balance: number | null = null;
  if (rawNode.kind === "video_replicate" || rawNode.kind === "video_animate") {
    try {
      const prepared = await prepareVideoNode(c.env, board, rawNode);
      sourceNode = prepared.node;
      quote = prepared.quote;
      balance = prepared.balance;
    } catch (error) {
      const message = error instanceof Error ? error.message : "video_preflight_failed";
      if (message.startsWith("poyo_insufficient_credits:")) {
        const [, available, required] = message.split(":");
        return c.json({ error: "poyo_insufficient_credits", credits: Number(available), requiredCredits: Number(required) }, 402);
      }
      return c.json({ error: message }, message.includes("not_configured") ? 503 : 422);
    }
  }

  const dna = sourceNode.identity === "maju" ? await readDnaSnapshot(c.env.DB) : null;
  if (sourceNode.identity === "maju" && !dna) return c.json({ error: "dna_profile_not_found" }, 409);
  const now = new Date().toISOString();
  let built;
  try {
    built = buildGenerationRequests({ projectId, sourceNode, board, dna, now, resolveAssetId: (node) => node.assetId });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "generation_contract_failed" }, 422);
  }
  if (!built.items.length) return c.json({ error: "generation_has_no_items" }, 400);
  const runId = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      `INSERT INTO generation_runs(id,project_id,source_node_id,kind,engine,status,progress,stage,request_json,item_count,estimated_credits,created_at,updated_at)
       VALUES(?1,?2,?3,?4,?5,'pending',10,'Na fila',?6,?7,?8,?9,?9)`,
    ).bind(runId, projectId, sourceNodeId, built.run.kind, built.run.engine, JSON.stringify(built.run), built.items.length, quote?.estimatedCredits ?? null, now).run();
    for (const request of built.items) {
      await c.env.DB.prepare(
        `INSERT INTO generation_items(id,run_id,ordinal,status,progress,stage,request_json,estimated_credits,created_at,updated_at)
         VALUES(?1,?2,?3,'pending',10,'Na fila',?4,?5,?6,?6)`,
      ).bind(crypto.randomUUID(), runId, request.ordinal, JSON.stringify(request), request.video?.estimatedCredits ?? null, now).run();
    }
  } catch (error) {
    await c.env.DB.prepare("DELETE FROM generation_runs WHERE id=?1").bind(runId).run();
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("UNIQUE")) return c.json({ error: "generation_already_active" }, 409);
    throw error;
  }
  if (quote && built.items.every((item) => item.engine !== "chatgpt")) await syncVideoItems(c, runId);
  return c.json({ run: await loadRun(c.env.DB, runId), preflight: quote ? { quote, balanceCredits: balance, remainingCredits: balance == null ? null : balance - quote.estimatedCredits } : null }, 201);
});

generationRoutes.get("/generation-runs/:id", async (c) => {
  const runId = c.req.param("id");
  const existing = await loadRun(c.env.DB, runId);
  if (!existing) return c.json({ error: "generation_run_not_found" }, 404);
  if (existing.kind === "video_replicate" || existing.kind === "video_animate") {
    try { await syncVideoItems(c, runId); } catch (error) { console.error("video sync", runId, error); }
  }
  return c.json({ run: await loadRun(c.env.DB, runId) });
});

generationRoutes.get("/projects/:id/generation-runs", async (c) => {
  const rows = await c.env.DB.prepare("SELECT id FROM generation_runs WHERE project_id=?1 ORDER BY created_at DESC LIMIT 50").bind(c.req.param("id")).all<{ id: string }>();
  const runs: GenerationRun[] = [];
  for (const row of rows.results ?? []) { const run = await loadRun(c.env.DB, row.id); if (run) runs.push(run); }
  return c.json({ runs });
});

generationRoutes.get("/generation-agent/status", async (c) => {
  const row = await c.env.DB.prepare("SELECT id,state,detail,last_seen_at FROM generation_agent_heartbeats WHERE id='local'").first<HeartbeatRow>();
  if (!row) return c.json({ online: false, state: "offline", lastSeenAt: null, detail: null });
  const online = Date.now() - new Date(row.last_seen_at).getTime() <= 20_000;
  return c.json({ online, state: online ? row.state : "offline", lastSeenAt: row.last_seen_at, detail: row.detail });
});

generationRoutes.post("/generation-agent/heartbeat", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { state?: unknown; detail?: unknown } = await c.req.json().catch(() => ({}));
  const state = typeof body.state === "string" && body.state.trim() ? body.state.trim().slice(0, 80) : "idle";
  const detail = typeof body.detail === "string" && body.detail.trim() ? body.detail.trim().slice(0, 2000) : null;
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO generation_agent_heartbeats(id,state,detail,last_seen_at) VALUES('local',?1,?2,?3)
     ON CONFLICT(id) DO UPDATE SET state=excluded.state,detail=excluded.detail,last_seen_at=excluded.last_seen_at`,
  ).bind(state, detail, now).run();
  return c.json({ ok: true, state, lastSeenAt: now });
});

generationRoutes.get("/generation-agent/next-item", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  await expireStaleImageItems(c.env.DB);
  const row = await c.env.DB.prepare(
    `SELECT gi.* FROM generation_items gi JOIN generation_runs gr ON gr.id=gi.run_id
     WHERE gi.status='pending' AND json_extract(gi.request_json,'$.engine')='chatgpt'
     ORDER BY gr.created_at ASC,gi.ordinal ASC LIMIT 1`,
  ).first<ItemRow>();
  return c.json({ item: row ? toItem(row) : null });
});

generationRoutes.post("/generation-items/:id/claim", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { agentId?: unknown } = await c.req.json().catch(() => ({}));
  const agentId = typeof body.agentId === "string" && body.agentId.trim() ? body.agentId.trim().slice(0, 120) : "local";
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE generation_items SET status='claimed',progress=20,stage='Agent assumiu',agent_id=?1,claimed_at=?2,updated_at=?2
     WHERE id=?3 AND status='pending' AND json_extract(request_json,'$.engine')='chatgpt'`,
  ).bind(agentId, now, c.req.param("id")).run();
  if (!result.meta.changes) return c.json({ error: "generation_item_not_pending" }, 409);
  const row = await c.env.DB.prepare("SELECT * FROM generation_items WHERE id=?1").bind(c.req.param("id")).first<ItemRow>();
  if (row) await refreshRun(c.env.DB, row.run_id);
  return c.json({ item: row ? toItem(row) : null });
});

generationRoutes.post("/generation-items/:id/progress", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { progress?: unknown; stage?: unknown } = await c.req.json().catch(() => ({}));
  const progress = normalizeGenerationProgress(body.progress);
  const stage = typeof body.stage === "string" ? body.stage.trim().slice(0, 160) : "";
  if (progress === null || !stage) return c.json({ error: "invalid_progress" }, 400);
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE generation_items SET status='running',progress=?1,stage=?2,updated_at=?3 WHERE id=?4 AND status IN ('claimed','running')`,
  ).bind(progress, stage, now, c.req.param("id")).run();
  if (!result.meta.changes) return c.json({ error: "generation_item_not_active" }, 409);
  const row = await c.env.DB.prepare("SELECT run_id FROM generation_items WHERE id=?1").bind(c.req.param("id")).first<{ run_id: string }>();
  if (row) await refreshRun(c.env.DB, row.run_id);
  return c.json({ ok: true, progress, stage });
});

generationRoutes.post("/generation-items/:id/complete", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const itemId = c.req.param("id");
  const item = await c.env.DB.prepare("SELECT * FROM generation_items WHERE id=?1").bind(itemId).first<ItemRow>();
  if (!item) return c.json({ error: "generation_item_not_found" }, 404);
  if (!["claimed", "running"].includes(item.status)) return c.json({ error: "generation_item_not_active" }, 409);
  const request = JSON.parse(item.request_json) as GenerationItemRequest;
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/") || file.size <= 0 || file.size > 50 * 1024 * 1024) return c.json({ error: "invalid_result_file" }, 400);
  const assetId = crypto.randomUUID();
  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : "png";
  const now = new Date().toISOString();

  if (request.purpose === "video_anchor") {
    const key = `canvas-input/${request.projectId}/${assetId}-motion-anchor.${extension || "png"}`;
    await c.env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type || "image/png" } });
    try {
      await c.env.DB.prepare(
        `INSERT INTO canvas_input_assets(id,project_id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at)
         VALUES(?1,?2,?3,'image',?4,?5,?6,NULL,?7)`,
      ).bind(assetId, request.projectId, "MAJU motion anchor", file.type || "image/png", file.size, key, now).run();
      await c.env.DB.prepare(
        `UPDATE generation_items SET status='completed',progress=100,stage='Âncora pronta',result_input_asset_id=?1,error_code=NULL,error_message=NULL,updated_at=?2,completed_at=?2 WHERE id=?3`,
      ).bind(assetId, now, itemId).run();
    } catch (error) {
      await c.env.MEDIA.delete(key);
      await c.env.DB.prepare("DELETE FROM canvas_input_assets WHERE id=?1").bind(assetId).run();
      throw error;
    }
  } else {
    const key = `library/generated_image/${assetId}.${extension || "png"}`;
    await c.env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type || "image/png" } });
    try {
      await c.env.DB.prepare(
        `INSERT INTO library_assets(id,name,kind,identity_variant,mime_type,size_bytes,r2_key,created_at)
         VALUES(?1,?2,'generated_image',NULL,?3,?4,?5,?6)`,
      ).bind(assetId, `MAJU-${item.run_id}-${item.ordinal + 1}`, file.type || "image/png", file.size, key, now).run();
      await c.env.DB.prepare(
        `UPDATE generation_items SET status='completed',progress=100,stage='Concluído',result_asset_id=?1,error_code=NULL,error_message=NULL,updated_at=?2,completed_at=?2 WHERE id=?3`,
      ).bind(assetId, now, itemId).run();
    } catch (error) {
      await c.env.MEDIA.delete(key);
      await c.env.DB.prepare("DELETE FROM library_assets WHERE id=?1").bind(assetId).run();
      throw error;
    }
  }
  await refreshRun(c.env.DB, item.run_id);
  return c.json({ run: await loadRun(c.env.DB, item.run_id) });
});

generationRoutes.post("/generation-items/:id/fail", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { code?: unknown; message?: unknown } = await c.req.json().catch(() => ({}));
  const code = typeof body.code === "string" && body.code.trim() ? body.code.trim() : "generation_failed";
  const message = typeof body.message === "string" && body.message.trim() ? body.message.trim() : "A geração falhou.";
  const row = await c.env.DB.prepare("SELECT id FROM generation_items WHERE id=?1").bind(c.req.param("id")).first<{ id: string }>();
  if (!row) return c.json({ error: "generation_item_not_found" }, 404);
  await failItem(c.env.DB, row.id, code, message);
  const updated = await c.env.DB.prepare("SELECT run_id FROM generation_items WHERE id=?1").bind(row.id).first<{ run_id: string }>();
  return c.json({ run: updated ? await loadRun(c.env.DB, updated.run_id) : null });
});
