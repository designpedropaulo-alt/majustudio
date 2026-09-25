import { Hono } from "hono";
import {
  buildImageGenerationRequest,
  isCanvasBoard,
  normalizeGenerationProgress,
  type ImageGenerationDnaSnapshot,
  type ImageGenerationJob,
} from "../shared/generation";
import type { CanvasBoard } from "../shared/canvas";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  MAJUSTUDIO_AGENT_TOKEN?: string;
};

type CanvasRow = {
  project_id: string;
  board_json: string;
  version: number;
  updated_at: string;
};

type GenerationRow = {
  id: string;
  project_id: string;
  source_node_id: string;
  status: ImageGenerationJob["status"];
  progress: number;
  stage: string;
  request_json: string;
  result_asset_id: string | null;
  error_code: string | null;
  error_message: string | null;
  agent_id: string | null;
  claimed_at: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

type DnaRow = {
  traits_json: string;
  rules_json: string;
  face_asset_id: string | null;
  half_body_asset_id: string | null;
  full_body_asset_id: string | null;
  back_asset_id: string | null;
};

type HeartbeatRow = {
  id: string;
  state: string;
  detail: string | null;
  last_seen_at: string;
};

export const stage6Routes = new Hono<{ Bindings: Bindings }>();

function toGeneration(row: GenerationRow): ImageGenerationJob {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceNodeId: row.source_node_id,
    status: row.status,
    progress: row.progress,
    stage: row.stage,
    request: JSON.parse(row.request_json),
    resultAssetId: row.result_asset_id,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    agentId: row.agent_id,
    claimedAt: row.claimed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

function agentAuthorized(authorization: string | undefined, token: string | undefined) {
  return !!authorization && !!token && authorization === `Bearer ${token}`;
}

function requireAgent(c: { req: { header(name: string): string | undefined }; env: Bindings }) {
  return agentAuthorized(c.req.header("Authorization"), c.env.MAJUSTUDIO_AGENT_TOKEN);
}

async function projectExists(db: D1Database, projectId: string) {
  return !!(await db.prepare("SELECT id FROM projects WHERE id = ?1").bind(projectId).first<{ id: string }>());
}

async function readCanvas(db: D1Database, projectId: string): Promise<CanvasBoard | null> {
  const row = await db.prepare(
    "SELECT project_id, board_json, version, updated_at FROM project_canvases WHERE project_id = ?1",
  ).bind(projectId).first<CanvasRow>();
  if (!row) return null;
  const parsed: unknown = JSON.parse(row.board_json);
  return isCanvasBoard(parsed) ? parsed : null;
}

async function readDnaSnapshot(db: D1Database): Promise<ImageGenerationDnaSnapshot | null> {
  const row = await db.prepare(
    `SELECT traits_json, rules_json, face_asset_id, half_body_asset_id, full_body_asset_id, back_asset_id
     FROM dna_profiles WHERE id = 'maju'`,
  ).first<DnaRow>();
  if (!row) return null;
  const rules = JSON.parse(row.rules_json);
  return {
    profileId: "maju",
    traits: JSON.parse(row.traits_json),
    rules: Array.isArray(rules) ? rules.filter((item): item is string => typeof item === "string") : [],
    authorityAssetIds: {
      face: row.face_asset_id,
      halfBody: row.half_body_asset_id,
      fullBody: row.full_body_asset_id,
      back: row.back_asset_id,
    },
  };
}

async function expireStaleJobs(db: D1Database) {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const now = new Date().toISOString();
  await db.prepare(
    `UPDATE image_generation_jobs
     SET status = 'failed', progress = 0, stage = 'Agent desconectado', error_code = 'agent_stale',
         error_message = 'Geração interrompida porque o Agent deixou de responder.', updated_at = ?1, completed_at = ?1
     WHERE status IN ('claimed', 'running') AND updated_at < ?2`,
  ).bind(now, cutoff).run();
}

stage6Routes.get("/projects/:id/canvas", async (c) => {
  const projectId = c.req.param("id");
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);
  const board = await readCanvas(c.env.DB, projectId);
  return c.json({ board });
});

stage6Routes.put("/projects/:id/canvas", async (c) => {
  const projectId = c.req.param("id");
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);

  const body: { board?: unknown } = await c.req.json().catch(() => ({}));
  if (!isCanvasBoard(body.board)) return c.json({ error: "invalid_canvas_board" }, 400);

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO project_canvases (project_id, board_json, version, updated_at)
     VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(project_id) DO UPDATE SET board_json = excluded.board_json, version = excluded.version, updated_at = excluded.updated_at`,
  ).bind(projectId, JSON.stringify(body.board), body.board.version, now).run();

  return c.json({ ok: true, updatedAt: now });
});

stage6Routes.post("/image-generations", async (c) => {
  const body: { projectId?: unknown; sourceNodeId?: unknown } = await c.req.json().catch(() => ({}));
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sourceNodeId = typeof body.sourceNodeId === "string" ? body.sourceNodeId.trim() : "";
  if (!projectId || !sourceNodeId) return c.json({ error: "invalid_generation_request" }, 400);
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);

  const board = await readCanvas(c.env.DB, projectId);
  if (!board) return c.json({ error: "canvas_not_saved" }, 409);
  const sourceNode = board.nodes.find((node) => node.id === sourceNodeId);
  if (!sourceNode) return c.json({ error: "source_node_not_found" }, 404);
  if (sourceNode.kind !== "image") return c.json({ error: "source_node_must_be_image" }, 400);

  const dna = sourceNode.identity === "maju" ? await readDnaSnapshot(c.env.DB) : null;
  if (sourceNode.identity === "maju" && !dna) return c.json({ error: "dna_profile_not_found" }, 409);

  const now = new Date().toISOString();
  const request = buildImageGenerationRequest({
    projectId,
    sourceNode,
    board,
    dna,
    now,
    resolveAssetId: (node) => node.assetId,
  });
  if (!request.prompt) return c.json({ error: "generation_prompt_required" }, 400);

  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      `INSERT INTO image_generation_jobs
       (id, project_id, source_node_id, status, progress, stage, request_json, created_at, updated_at)
       VALUES (?1, ?2, ?3, 'pending', 10, 'Na fila', ?4, ?5, ?5)`,
    ).bind(id, projectId, sourceNodeId, JSON.stringify(request), now).run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("UNIQUE")) return c.json({ error: "generation_already_active" }, 409);
    throw error;
  }

  const row = await c.env.DB.prepare("SELECT * FROM image_generation_jobs WHERE id = ?1").bind(id).first<GenerationRow>();
  if (!row) return c.json({ error: "generation_create_failed" }, 500);
  return c.json({ generation: toGeneration(row) }, 201);
});

stage6Routes.get("/image-generations/agent/status", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT id, state, detail, last_seen_at FROM image_agent_heartbeats WHERE id = 'local'",
  ).first<HeartbeatRow>();
  if (!row) return c.json({ online: false, state: "offline", lastSeenAt: null, detail: null });
  const online = Date.now() - new Date(row.last_seen_at).getTime() <= 20_000;
  return c.json({ online, state: online ? row.state : "offline", lastSeenAt: row.last_seen_at, detail: row.detail });
});

stage6Routes.post("/image-generations/agent/heartbeat", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { state?: unknown; detail?: unknown } = await c.req.json().catch(() => ({}));
  const state = typeof body.state === "string" && body.state.trim() ? body.state.trim().slice(0, 80) : "idle";
  const detail = typeof body.detail === "string" && body.detail.trim() ? body.detail.trim().slice(0, 2000) : null;
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO image_agent_heartbeats (id, state, detail, last_seen_at)
     VALUES ('local', ?1, ?2, ?3)
     ON CONFLICT(id) DO UPDATE SET state = excluded.state, detail = excluded.detail, last_seen_at = excluded.last_seen_at`,
  ).bind(state, detail, now).run();
  return c.json({ ok: true, state, lastSeenAt: now });
});

stage6Routes.get("/image-generations/agent/next", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  await expireStaleJobs(c.env.DB);
  const row = await c.env.DB.prepare(
    "SELECT * FROM image_generation_jobs WHERE status = 'pending' ORDER BY created_at ASC LIMIT 1",
  ).first<GenerationRow>();
  return c.json({ generation: row ? toGeneration(row) : null });
});

stage6Routes.post("/image-generations/:id/claim", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { agentId?: unknown } = await c.req.json().catch(() => ({}));
  const agentId = typeof body.agentId === "string" && body.agentId.trim() ? body.agentId.trim().slice(0, 120) : "local";
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE image_generation_jobs
     SET status = 'claimed', progress = 20, stage = 'Agent assumiu', agent_id = ?1, claimed_at = ?2, updated_at = ?2
     WHERE id = ?3 AND status = 'pending'`,
  ).bind(agentId, now, c.req.param("id")).run();
  if (!result.meta.changes) return c.json({ error: "generation_not_pending" }, 409);
  const row = await c.env.DB.prepare("SELECT * FROM image_generation_jobs WHERE id = ?1").bind(c.req.param("id")).first<GenerationRow>();
  return c.json({ generation: row ? toGeneration(row) : null });
});

stage6Routes.post("/image-generations/:id/progress", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { progress?: unknown; stage?: unknown } = await c.req.json().catch(() => ({}));
  const progress = normalizeGenerationProgress(body.progress);
  const stage = typeof body.stage === "string" ? body.stage.trim().slice(0, 160) : "";
  if (progress === null || !stage) return c.json({ error: "invalid_progress" }, 400);
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE image_generation_jobs
     SET status = 'running', progress = ?1, stage = ?2, updated_at = ?3
     WHERE id = ?4 AND status IN ('claimed', 'running')`,
  ).bind(progress, stage, now, c.req.param("id")).run();
  if (!result.meta.changes) return c.json({ error: "generation_not_active" }, 409);
  return c.json({ ok: true, progress, stage });
});

stage6Routes.post("/image-generations/:id/complete", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const jobId = c.req.param("id");
  const job = await c.env.DB.prepare("SELECT * FROM image_generation_jobs WHERE id = ?1").bind(jobId).first<GenerationRow>();
  if (!job) return c.json({ error: "generation_not_found" }, 404);
  if (!["claimed", "running"].includes(job.status)) return c.json({ error: "generation_not_active" }, 409);

  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/") || file.size <= 0 || file.size > 50 * 1024 * 1024) {
    return c.json({ error: "invalid_result_file" }, 400);
  }

  const assetId = crypto.randomUUID();
  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : "png";
  const key = `library/generated_image/${assetId}.${extension || "png"}`;
  const now = new Date().toISOString();
  await c.env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type || "image/png" } });

  try {
    await c.env.DB.prepare(
      `INSERT INTO library_assets (id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at)
       VALUES (?1, ?2, 'generated_image', NULL, ?3, ?4, ?5, ?6)`,
    ).bind(assetId, `MAJU-${jobId}`, file.type || "image/png", file.size, key, now).run();

    const result = await c.env.DB.prepare(
      `UPDATE image_generation_jobs
       SET status = 'completed', progress = 100, stage = 'Concluído', result_asset_id = ?1,
           error_code = NULL, error_message = NULL, updated_at = ?2, completed_at = ?2
       WHERE id = ?3 AND status IN ('claimed', 'running')`,
    ).bind(assetId, now, jobId).run();
    if (!result.meta.changes) throw new Error("generation_not_active");
  } catch (error) {
    await c.env.MEDIA.delete(key);
    await c.env.DB.prepare("DELETE FROM library_assets WHERE id = ?1").bind(assetId).run();
    throw error;
  }

  const row = await c.env.DB.prepare("SELECT * FROM image_generation_jobs WHERE id = ?1").bind(jobId).first<GenerationRow>();
  return c.json({ generation: row ? toGeneration(row) : null });
});

stage6Routes.post("/image-generations/:id/fail", async (c) => {
  if (!requireAgent(c)) return c.json({ error: "unauthorized" }, 401);
  const body: { code?: unknown; message?: unknown } = await c.req.json().catch(() => ({}));
  const code = typeof body.code === "string" && body.code.trim() ? body.code.trim().slice(0, 80) : "agent_error";
  const message = typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 2000) : "Falha no Agent.";
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE image_generation_jobs
     SET status = 'failed', progress = 0, stage = 'Falhou', error_code = ?1, error_message = ?2,
         updated_at = ?3, completed_at = ?3
     WHERE id = ?4 AND status IN ('pending', 'claimed', 'running')`,
  ).bind(code, message, now, c.req.param("id")).run();
  if (!result.meta.changes) return c.json({ error: "generation_not_active" }, 409);
  return c.json({ ok: true });
});

stage6Routes.get("/image-generations/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM image_generation_jobs WHERE id = ?1")
    .bind(c.req.param("id"))
    .first<GenerationRow>();
  if (!row) return c.json({ error: "generation_not_found" }, 404);
  return c.json({ generation: toGeneration(row) });
});

stage6Routes.get("/projects/:id/image-generations", async (c) => {
  const projectId = c.req.param("id");
  const result = await c.env.DB.prepare(
    "SELECT * FROM image_generation_jobs WHERE project_id = ?1 ORDER BY created_at DESC LIMIT 50",
  ).bind(projectId).all<GenerationRow>();
  return c.json({ generations: (result.results ?? []).map(toGeneration) });
});
