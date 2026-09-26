import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
import {
  buildGenerationRequests,
  type GenerationDnaSnapshot,
  type GenerationItem,
  type GenerationItemRequest,
  type GenerationRun,
  type GenerationRunRequest,
  type GenerationStatus,
} from "../shared/generation";
import {
  POYO_IMAGE_ESTIMATED_CREDITS,
  POYO_IMAGE_MODEL,
  POYO_IMAGE_QUALITY,
  POYO_IMAGE_RESOLUTION,
  POYO_IMAGE_SIZE,
  PoyoProvider,
} from "./poyo";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  POYO_API_KEY?: string;
  MAJUSTUDIO_PROVIDER_MEDIA_SECRET?: string;
};
type CanvasRow = { board_json: string };
type DnaRow = { traits_json: string; rules_json: string; identity_board_asset_id: string | null };
type DnaAuthorityIdRow = { group_key: "face_close" | "expression_angle" | "full_body" | "back"; asset_id: string };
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
  created_at: string; updated_at: string; completed_at: string | null;
};
type MediaRow = { id: string; project_id: string | null; r2_key: string; mime_type: string; media_kind: "image" | "video"; duration_seconds: number | null };
type RouteContext = { env: Bindings; req: { url: string } };

const PROVIDER_MEDIA_TTL_SECONDS = 2 * 60 * 60;
export const poyoImageRoutes = new Hono<{ Bindings: Bindings }>();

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
    `SELECT traits_json,rules_json,identity_board_asset_id FROM dna_profiles WHERE id='maju'`,
  ).first<DnaRow>();
  if (!row) return null;
  const authorityResult = await db.prepare(
    `SELECT group_key,asset_id FROM dna_authority_assets WHERE profile_id='maju' ORDER BY group_key ASC,sort_order ASC,created_at ASC`,
  ).all<DnaAuthorityIdRow>();
  const authorityAssetIds: GenerationDnaSnapshot["authorityAssetIds"] = {
    identityBoard: row.identity_board_asset_id,
    faceClose: [], expressionAngle: [], fullBody: [], back: [],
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
    `SELECT id,project_id,r2_key,mime_type,media_kind,duration_seconds FROM canvas_input_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>();
  if (input) return input;
  return await db.prepare(
    `SELECT id,NULL AS project_id,r2_key,mime_type,CASE WHEN kind='video' THEN 'video' ELSE 'image' END AS media_kind,NULL AS duration_seconds
     FROM library_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>() ?? null;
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
  const terminal = completed + failed === items.length;
  const progress = Math.round(items.reduce((sum, item) => sum + item.progress, 0) / items.length);
  let status: GenerationStatus = pending === items.length ? "pending" : active > 0 || pending > 0 ? "running" : "failed";
  let stage = pending === items.length ? "Na fila" : `${completed + failed}/${items.length} etapas concluídas`;
  let completedAt: string | null = null;
  if (terminal) {
    status = failed === 0 ? "completed" : completed > 0 ? "partial" : "failed";
    stage = failed === 0 ? "Concluído" : completed > 0 ? `Concluído com ${failed} falha(s)` : "Falhou";
    completedAt = new Date().toISOString();
  }
  const estimated = items.map((item) => item.estimated_credits).filter((value): value is number => typeof value === "number");
  const actual = items.map((item) => item.actual_credits).filter((value): value is number => typeof value === "number");
  const now = new Date().toISOString();
  await db.prepare(
    `UPDATE generation_runs SET status=?1,progress=?2,stage=?3,completed_count=?4,failed_count=?5,estimated_credits=?6,actual_credits=?7,updated_at=?8,completed_at=?9 WHERE id=?10`,
  ).bind(
    status,
    terminal && status === "completed" ? 100 : progress,
    stage,
    completed,
    failed,
    estimated.length === items.length ? estimated.reduce((sum, value) => sum + value, 0) : null,
    actual.length ? actual.reduce((sum, value) => sum + value, 0) : null,
    now,
    completedAt,
    runId,
  ).run();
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

async function resolveImageAssetIds(db: D1Database, request: GenerationItemRequest) {
  const rawIds: string[] = [];
  const identityBoard = request.dna?.authorityAssetIds.identityBoard;
  if (identityBoard) rawIds.push(identityBoard);
  for (const reference of request.references) if (reference.assetId && !rawIds.includes(reference.assetId)) rawIds.push(reference.assetId);

  const imageIds: string[] = [];
  for (const assetId of rawIds) {
    const media = await findMedia(db, assetId);
    if (!media) throw new Error(`poyo_image_reference_missing:${assetId}`);
    if (media.media_kind === "image") {
      if (!imageIds.includes(assetId)) imageIds.push(assetId);
      continue;
    }
    if (request.purpose !== "video_anchor") throw new Error(`poyo_image_reference_invalid:${assetId}`);
    const frame = await db.prepare("SELECT frame_asset_id FROM canvas_asset_frames WHERE video_asset_id=?1")
      .bind(assetId).first<{ frame_asset_id: string }>();
    if (!frame?.frame_asset_id) throw new Error("video_source_frame_required");
    if (!imageIds.includes(frame.frame_asset_id)) imageIds.push(frame.frame_asset_id);
  }
  return imageIds;
}

function imagePrompt(request: GenerationItemRequest) {
  const dna = request.dna;
  const rules = Array.isArray(dna?.rules) ? dna.rules : [];
  const labels: string[] = [];
  if (dna?.authorityAssetIds.identityBoard) labels.push("MAJU IDENTITY BOARD — sole canonical visual identity authority");
  for (const reference of request.references) {
    if (!reference.assetId) continue;
    labels.push(`${request.purpose === "video_anchor" && reference.role === "source" ? "SOURCE VIDEO FRAME" : "External reference"} — ${reference.role}${reference.name ? ` — ${reference.name}` : ""}`);
  }
  return [
    request.purpose === "video_anchor" ? "Create one photorealistic MAJU anchor frame for motion transfer." : "Create one photorealistic image for MAJUSTUDIO.",
    "PRIORITY ORDER — MUST FOLLOW:",
    "1. MAJU DNA is the highest authority for identity, face, body, skin, hair identity and canonical proportions.",
    "2. USER TEXT is the authority for requested changes, exceptions and explicit instructions.",
    "3. EXTERNAL REFERENCES are visual authorities for composition, pose, clothing, scene, framing, lighting and style unless they conflict with DNA or user text.",
    "USER DIRECTION:",
    request.prompt || "Preserve the requested visual reference attributes while keeping MAJU identity.",
    "CONTROLS:",
    `Composition: ${request.controls.composition}`,
    `Clothes: ${request.controls.clothes}`,
    `Scene: ${request.controls.scene}`,
    `Identity: ${request.controls.identity}`,
    dna ? "IDENTITY: Preserve the MAJU canonical identity naturally." : "IDENTITY: Free.",
    dna ? `Canonical traits: ${JSON.stringify(dna.traits)}` : "",
    rules.length ? `Canonical rules:\n- ${rules.join("\n- ")}` : "",
    labels.length ? `REFERENCE IMAGES IN ORDER:\n${labels.map((label, index) => `${index + 1}. ${label}`).join("\n")}` : "REFERENCE IMAGES: none",
    request.purpose === "video_anchor"
      ? "Preserve the source frame framing, crop, camera distance, perspective, pose geometry, body orientation, clothing, environment, lighting and visible objects. Replace only the woman with MAJU. Return only the final anchor image."
      : "Per-item instructions override only the explicitly requested visual element. Return only the generated image.",
  ].filter(Boolean).join("\n\n");
}

function extensionForImage(contentType: string) {
  const type = contentType.toLowerCase().split(";", 1)[0];
  if (type === "image/jpeg") return "jpg";
  if (type === "image/webp") return "webp";
  return "png";
}

async function saveProviderImage(env: Bindings, item: ItemRow, request: GenerationItemRequest, fileUrl: string) {
  if (request.purpose === "video_anchor" && item.result_input_asset_id) return { inputAssetId: item.result_input_asset_id, libraryAssetId: null };
  if (request.purpose === "output" && item.result_asset_id) return { inputAssetId: null, libraryAssetId: item.result_asset_id };

  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error(`provider_result_download_failed:${response.status}`);
  const buffer = await response.arrayBuffer();
  if (!buffer.byteLength) throw new Error("provider_result_empty");
  const mimeType = response.headers.get("content-type")?.split(";", 1)[0] || "image/png";
  if (!mimeType.startsWith("image/")) throw new Error(`provider_result_not_image:${mimeType}`);
  const assetId = crypto.randomUUID();
  const extension = extensionForImage(mimeType);
  const now = new Date().toISOString();

  if (request.purpose === "video_anchor") {
    const key = `canvas-input/${request.projectId}/${assetId}-motion-anchor.${extension}`;
    await env.MEDIA.put(key, buffer, { httpMetadata: { contentType: mimeType } });
    try {
      await env.DB.prepare(
        `INSERT INTO canvas_input_assets(id,project_id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at)
         VALUES(?1,?2,'MAJU motion anchor','image',?3,?4,?5,NULL,?6)`,
      ).bind(assetId, request.projectId, mimeType, buffer.byteLength, key, now).run();
    } catch (error) {
      await env.MEDIA.delete(key);
      throw error;
    }
    return { inputAssetId: assetId, libraryAssetId: null };
  }

  const key = `library/generated_image/${assetId}.${extension}`;
  await env.MEDIA.put(key, buffer, { httpMetadata: { contentType: mimeType } });
  try {
    await env.DB.prepare(
      `INSERT INTO library_assets(id,name,kind,identity_variant,mime_type,size_bytes,r2_key,created_at)
       VALUES(?1,?2,'generated_image',NULL,?3,?4,?5,?6)`,
    ).bind(assetId, `MAJU-${item.run_id}-${item.ordinal + 1}`, mimeType, buffer.byteLength, key, now).run();
  } catch (error) {
    await env.MEDIA.delete(key);
    throw error;
  }
  return { inputAssetId: null, libraryAssetId: assetId };
}

async function syncImageItems(context: RouteContext, runId: string) {
  const { env } = context;
  const provider = new PoyoProvider(env.POYO_API_KEY);
  const secret = env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET;
  if (!secret) throw new Error("provider_media_secret_not_configured");
  const result = await env.DB.prepare("SELECT * FROM generation_items WHERE run_id=?1 ORDER BY ordinal ASC").bind(runId).all<ItemRow>();

  for (const original of result.results ?? []) {
    let item = await env.DB.prepare("SELECT * FROM generation_items WHERE id=?1").bind(original.id).first<ItemRow>();
    if (!item) continue;
    const request = JSON.parse(item.request_json) as GenerationItemRequest;
    if (request.engine !== "poyo_image" || request.video != null || !["output", "video_anchor"].includes(request.purpose)) continue;

    if (item.status === "pending" && !item.provider_job_id) {
      const claimed = await env.DB.prepare(
        `UPDATE generation_items SET status='running',progress=35,stage='Enviando para PoYo',updated_at=?1 WHERE id=?2 AND status='pending' AND provider_job_id IS NULL`,
      ).bind(new Date().toISOString(), item.id).run();
      if (!claimed.meta.changes) continue;
      try {
        const assetIds = await resolveImageAssetIds(env.DB, request);
        if (assetIds.length > 16) throw new Error("poyo_image_reference_limit_exceeded");
        const imageUrls = await Promise.all(assetIds.map((assetId) => signedMediaUrl(context.req.url, secret, assetId)));
        const balance = await provider.getBalance();
        if (balance == null) throw new Error("poyo_balance_unavailable");
        if (balance < POYO_IMAGE_ESTIMATED_CREDITS) throw new Error(`poyo_insufficient_credits:${balance}:${POYO_IMAGE_ESTIMATED_CREDITS}`);
        const task = await provider.submitImage({ prompt: imagePrompt(request), imageUrls });
        if (!task.id) throw new Error("poyo_task_id_missing");
        await env.DB.prepare(
          `UPDATE generation_items SET provider_job_id=?1,progress=?2,stage=?3,estimated_credits=?4,updated_at=?5 WHERE id=?6`,
        ).bind(
          task.id,
          Math.max(40, task.progress),
          request.purpose === "video_anchor" ? "Gerando âncora na PoYo" : "Gerando imagem na PoYo",
          POYO_IMAGE_ESTIMATED_CREDITS,
          new Date().toISOString(),
          item.id,
        ).run();
      } catch (error) {
        await failItem(env.DB, item.id, "poyo_image_submit_failed", error instanceof Error ? error.message : "Falha ao enviar imagem para a PoYo.");
        continue;
      }
      item = await env.DB.prepare("SELECT * FROM generation_items WHERE id=?1").bind(item.id).first<ItemRow>();
      if (!item) continue;
    }

    if (item.status === "running" && item.provider_job_id) {
      try {
        const task = await provider.getTask(item.provider_job_id);
        if (task.status === "failed") {
          await failItem(env.DB, item.id, "poyo_image_generation_failed", task.error || "A PoYo informou falha na geração da imagem.");
          continue;
        }
        if (task.status === "succeeded") {
          const imageFile = task.files.find((file) => !file.type || file.type.includes("image")) ?? task.files[0];
          if (!imageFile) throw new Error("poyo_image_result_missing");
          const saved = await saveProviderImage(env, item, request, imageFile.url);
          const now = new Date().toISOString();
          await env.DB.prepare(
            `UPDATE generation_items SET status='completed',progress=100,stage=?1,result_asset_id=?2,result_input_asset_id=?3,actual_credits=?4,error_code=NULL,error_message=NULL,updated_at=?5,completed_at=?5 WHERE id=?6`,
          ).bind(
            request.purpose === "video_anchor" ? "Âncora pronta" : "Concluído",
            saved.libraryAssetId,
            saved.inputAssetId,
            task.creditsAmount,
            now,
            item.id,
          ).run();
        } else {
          await env.DB.prepare(
            `UPDATE generation_items SET progress=?1,stage=?2,actual_credits=COALESCE(?3,actual_credits),updated_at=?4 WHERE id=?5`,
          ).bind(
            Math.max(40, Math.min(95, task.progress)),
            request.purpose === "video_anchor" ? "Gerando âncora na PoYo" : "Gerando imagem na PoYo",
            task.creditsAmount,
            new Date().toISOString(),
            item.id,
          ).run();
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

poyoImageRoutes.post("/generation-runs", async (c, next) => {
  const body = await c.req.raw.clone().json().catch(() => ({})) as { projectId?: unknown; sourceNodeId?: unknown };
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sourceNodeId = typeof body.sourceNodeId === "string" ? body.sourceNodeId.trim() : "";
  if (!projectId || !sourceNodeId) return next();
  if (!(await projectExists(c.env.DB, projectId))) return next();
  const board = await readCanvas(c.env.DB, projectId);
  if (!board) return next();
  const sourceNode = board.nodes.find((node) => node.id === sourceNodeId);
  if (!sourceNode || sourceNode.kind !== "image") return next();
  if (!c.env.POYO_API_KEY) return c.json({ error: "POYO_API_KEY_not_configured" }, 503);
  if (!c.env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET) return c.json({ error: "provider_media_secret_not_configured" }, 503);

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
  for (const request of built.items) {
    const refs = await resolveImageAssetIds(c.env.DB, request).catch(() => [] as string[]);
    if (refs.length > 16) return c.json({ error: "poyo_image_reference_limit_exceeded" }, 422);
  }

  let balance: number | null;
  try { balance = await new PoyoProvider(c.env.POYO_API_KEY).getBalance(); }
  catch (error) { return c.json({ error: error instanceof Error ? error.message : "poyo_balance_unavailable" }, 502); }
  if (balance == null) return c.json({ error: "poyo_balance_unavailable" }, 502);
  const estimatedCredits = Number((built.items.length * POYO_IMAGE_ESTIMATED_CREDITS).toFixed(2));
  if (balance < estimatedCredits) return c.json({ error: "poyo_insufficient_credits", credits: balance, requiredCredits: estimatedCredits }, 402);

  const runId = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      `INSERT INTO generation_runs(id,project_id,source_node_id,kind,engine,status,progress,stage,request_json,item_count,estimated_credits,created_at,updated_at)
       VALUES(?1,?2,?3,?4,?5,'pending',10,'Na fila',?6,?7,?8,?9,?9)`,
    ).bind(runId, projectId, sourceNodeId, built.run.kind, built.run.engine, JSON.stringify(built.run), built.items.length, estimatedCredits, now).run();
    for (const request of built.items) {
      await c.env.DB.prepare(
        `INSERT INTO generation_items(id,run_id,ordinal,status,progress,stage,request_json,estimated_credits,created_at,updated_at)
         VALUES(?1,?2,?3,'pending',10,'Na fila',?4,?5,?6,?6)`,
      ).bind(crypto.randomUUID(), runId, request.ordinal, JSON.stringify(request), POYO_IMAGE_ESTIMATED_CREDITS, now).run();
    }
  } catch (error) {
    await c.env.DB.prepare("DELETE FROM generation_runs WHERE id=?1").bind(runId).run();
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("UNIQUE")) return c.json({ error: "generation_already_active" }, 409);
    throw error;
  }

  await syncImageItems(c, runId);
  return c.json({
    run: await loadRun(c.env.DB, runId),
    preflight: {
      provider: "poyo", model: POYO_IMAGE_MODEL, quality: POYO_IMAGE_QUALITY, resolution: POYO_IMAGE_RESOLUTION,
      size: POYO_IMAGE_SIZE, estimatedCredits, balanceCredits: balance, remainingCredits: balance - estimatedCredits,
    },
  }, 201);
});

poyoImageRoutes.get("/generation-runs/:id", async (c, next) => {
  const run = await loadRun(c.env.DB, c.req.param("id"));
  if (!run) return next();
  const hasPoyoImageItem = run.items.some((item) => item.request.engine === "poyo_image" && item.status !== "cancelled");
  if (!hasPoyoImageItem) return next();
  try { await syncImageItems(c, run.id); }
  catch (error) { console.error("poyo image sync", run.id, error); }
  const updated = await loadRun(c.env.DB, run.id);
  if (updated?.engine === "poyo_image") return c.json({ run: updated });
  return next();
});
