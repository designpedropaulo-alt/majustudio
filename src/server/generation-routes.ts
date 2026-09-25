import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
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
import { quoteVideo, type VideoEngine, type VideoMode } from "../shared/video";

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
  face_asset_id: string | null;
  half_body_asset_id: string | null;
  full_body_asset_id: string | null;
  back_asset_id: string | null;
};
type RunRow = {
  id: string; project_id: string; source_node_id: string; kind: GenerationRun["kind"]; engine: GenerationRun["engine"];
  status: GenerationStatus; progress: number; stage: string; request_json: string; item_count: number; completed_count: number;
  failed_count: number; estimated_credits: number | null; actual_credits: number | null; error_code: string | null;
  error_message: string | null; created_at: string; updated_at: string; completed_at: string | null;
};
type ItemRow = {
  id: string; run_id: string; ordinal: number; status: GenerationStatus; progress: number; stage: string; request_json: string;
  result_asset_id: string | null; provider_job_id: string | null; estimated_credits: number | null; actual_credits: number | null;
  error_code: string | null; error_message: string | null; agent_id: string | null; claimed_at: string | null;
  created_at: string; updated_at: string; completed_at: string | null;
};
type HeartbeatRow = { id: string; state: string; detail: string | null; last_seen_at: string };

type CanvasAssetRow = { media_kind: "image" | "video"; duration_seconds: number | null };

export const generationRoutes = new Hono<{ Bindings: Bindings }>();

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
    `SELECT traits_json,rules_json,face_asset_id,half_body_asset_id,full_body_asset_id,back_asset_id
     FROM dna_profiles WHERE id='maju'`,
  ).first<DnaRow>();
  if (!row) return null;
  const rules = JSON.parse(row.rules_json);
  return {
    profileId: "maju",
    traits: JSON.parse(row.traits_json),
    rules: Array.isArray(rules) ? rules.filter((item): item is string => typeof item === "string") : [],
    authorityAssetIds: { face: row.face_asset_id, halfBody: row.half_body_asset_id, fullBody: row.full_body_asset_id, back: row.back_asset_id },
  };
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
  let stage = pending === items.length ? "Na fila" : `${completed + failed}/${items.length} processados`;
  let completedAt: string | null = null;
  if (terminal) {
    status = failed === 0 ? "completed" : completed > 0 ? "partial" : "failed";
    stage = failed === 0 ? "Concluído" : completed > 0 ? `Concluído com ${failed} falha(s)` : "Falhou";
    completedAt = new Date().toISOString();
  }
  const actualValues = items.map((item) => item.actual_credits).filter((value): value is number => typeof value === "number");
  const estimatedValues = items.map((item) => item.estimated_credits).filter((value): value is number => typeof value === "number");
  const now = new Date().toISOString();
  await db.prepare(
    `UPDATE generation_runs SET status=?1,progress=?2,stage=?3,completed_count=?4,failed_count=?5,
     estimated_credits=?6,actual_credits=?7,updated_at=?8,completed_at=?9 WHERE id=?10`,
  ).bind(
    status,
    terminal && status === "completed" ? 100 : progress,
    stage,
    completed,
    failed,
    estimatedValues.length === items.length ? estimatedValues.reduce((sum, value) => sum + value, 0) : null,
    actualValues.length ? actualValues.reduce((sum, value) => sum + value, 0) : null,
    now,
    completedAt,
    runId,
  ).run();
}

async function expireStaleImageItems(db: D1Database) {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const now = new Date().toISOString();
  const stale = await db.prepare(
    `SELECT id,run_id FROM generation_items
     WHERE status IN ('claimed','running') AND updated_at < ?1 AND request_json LIKE '%"engine":"chatgpt"%'`,
  ).bind(cutoff).all<{ id: string; run_id: string }>();
  for (const item of stale.results ?? []) {
    await db.prepare(
      `UPDATE generation_items SET status='failed',progress=0,stage='Agent desconectado',error_code='agent_stale',
       error_message='Geração interrompida porque o Agent deixou de responder.',updated_at=?1,completed_at=?1 WHERE id=?2`,
    ).bind(now, item.id).run();
    await refreshRun(db, item.run_id);
  }
}

async function videoQuoteFromRequest(db: D1Database, body: Record<string, unknown>) {
  const mode = body.mode === "video_replicate" || body.mode === "video_animate" ? body.mode as VideoMode : null;
  const engine = body.engine === "kling" || body.engine === "seed" ? body.engine as VideoEngine : null;
  if (!mode || !engine) throw new Error("invalid_video_quote");
  let durationSeconds = Number(body.durationSeconds);
  if (mode === "video_replicate") {
    const sourceAssetId = typeof body.sourceAssetId === "string" ? body.sourceAssetId.trim() : "";
    if (!sourceAssetId) throw new Error("video_source_required");
    const source = await db.prepare("SELECT media_kind,duration_seconds FROM canvas_input_assets WHERE id=?1").bind(sourceAssetId).first<CanvasAssetRow>();
    if (!source || source.media_kind !== "video" || source.duration_seconds == null) throw new Error("validated_video_source_required");
    durationSeconds = source.duration_seconds;
  }
  return quoteVideo({ mode, engine, durationSeconds });
}

// Canvas persistence. V1 boards are accepted and normalized to V2 by parseCanvasBoard.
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
  try {
    return c.json({ quote: await videoQuoteFromRequest(c.env.DB, body) });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "video_quote_failed" }, 422);
  }
});

generationRoutes.post("/generation-runs", async (c) => {
  const body: { projectId?: unknown; sourceNodeId?: unknown } = await c.req.json().catch(() => ({}));
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sourceNodeId = typeof body.sourceNodeId === "string" ? body.sourceNodeId.trim() : "";
  if (!projectId || !sourceNodeId) return c.json({ error: "invalid_generation_request" }, 400);
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);
  const board = await readCanvas(c.env.DB, projectId);
  if (!board) return c.json({ error: "canvas_not_saved" }, 409);
  const sourceNode = board.nodes.find((node) => node.id === sourceNodeId);
  if (!sourceNode) return c.json({ error: "source_node_not_found" }, 404);
  if (!["image", "video_replicate", "video_animate"].includes(sourceNode.kind)) return c.json({ error: "source_node_not_generatable" }, 400);

  // Video is deliberately fail-closed until paid PoYo preflight + submit lock are attached to this V2 run model.
  if (sourceNode.kind !== "image") {
    return c.json({ error: "video_provider_preflight_required", message: "Cotação disponível; geração paga ainda bloqueada até o preflight PoYo V2." }, 409);
  }

  const dna = sourceNode.identity === "maju" ? await readDnaSnapshot(c.env.DB) : null;
  if (sourceNode.identity === "maju" && !dna) return c.json({ error: "dna_profile_not_found" }, 409);
  const now = new Date().toISOString();
  const built = buildGenerationRequests({ projectId, sourceNode, board, dna, now, resolveAssetId: (node) => node.assetId });
  if (!built.items.length) return c.json({ error: "generation_has_no_items" }, 400);
  const runId = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      `INSERT INTO generation_runs(id,project_id,source_node_id,kind,engine,status,progress,stage,request_json,item_count,created_at,updated_at)
       VALUES(?1,?2,?3,?4,?5,'pending',10,'Na fila',?6,?7,?8,?8)`,
    ).bind(runId, projectId, sourceNodeId, built.run.kind, built.run.engine, JSON.stringify(built.run), built.items.length, now).run();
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
  return c.json({ run: await loadRun(c.env.DB, runId) }, 201);
});

generationRoutes.get("/generation-runs/:id", async (c) => {
  const run = await loadRun(c.env.DB, c.req.param("id"));
  if (!run) return c.json({ error: "generation_run_not_found" }, 404);
  return c.json({ run });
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
     WHERE gi.status='pending' AND gr.engine='chatgpt' ORDER BY gr.created_at ASC,gi.ordinal ASC LIMIT 1`,
  ).first<ItemRow>();
  return c.json({ item: row ? toItem(row) : null });
});

generationRoutes.post("/generation-items/:id/claim", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { agentId?: unknown } = await c.req.json().catch(() => ({}));
  const agentId = typeof body.agentId === "string" && body.agentId.trim() ? body.agentId.trim().slice(0, 120) : "local";
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE generation_items SET status='claimed',progress=20,stage='Agent assumiu',agent_id=?1,claimed_at=?2,updated_at=?2 WHERE id=?3 AND status='pending'`,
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
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/") || file.size <= 0 || file.size > 50 * 1024 * 1024) return c.json({ error: "invalid_result_file" }, 400);
  const assetId = crypto.randomUUID();
  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : "png";
  const key = `library/generated_image/${assetId}.${extension || "png"}`;
  const now = new Date().toISOString();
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
  await refreshRun(c.env.DB, item.run_id);
  return c.json({ run: await loadRun(c.env.DB, item.run_id) });
});

generationRoutes.post("/generation-items/:id/fail", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { code?: unknown; message?: unknown } = await c.req.json().catch(() => ({}));
  const code = typeof body.code === "string" && body.code.trim() ? body.code.trim().slice(0, 120) : "generation_failed";
  const message = typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 2000) : "A geração falhou.";
  const now = new Date().toISOString();
  const row = await c.env.DB.prepare("SELECT run_id FROM generation_items WHERE id=?1").bind(c.req.param("id")).first<{ run_id: string }>();
  if (!row) return c.json({ error: "generation_item_not_found" }, 404);
  await c.env.DB.prepare(
    `UPDATE generation_items SET status='failed',progress=0,stage='Falhou',error_code=?1,error_message=?2,updated_at=?3,completed_at=?3 WHERE id=?4`,
  ).bind(code, message, now, c.req.param("id")).run();
  await refreshRun(c.env.DB, row.run_id);
  return c.json({ run: await loadRun(c.env.DB, row.run_id) });
});
