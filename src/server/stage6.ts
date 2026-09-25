import { Hono } from "hono";
import { buildImageGenerationRequest, isCanvasBoard, type ImageGenerationDnaSnapshot, type ImageGenerationJob } from "../shared/generation";
import type { CanvasBoard } from "../shared/canvas";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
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
  const request = buildImageGenerationRequest({ projectId, sourceNode, board, dna, now });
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
