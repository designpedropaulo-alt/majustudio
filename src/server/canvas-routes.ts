import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
import { appendLibraryAssetToProjectCanvas } from "./library-canvas";

type Bindings = { DB: D1Database };
type CanvasRow = { board_json: string };

export const canvasRoutes = new Hono<{ Bindings: Bindings }>();

async function projectExists(db: D1Database, projectId: string) {
  return !!(await db.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>());
}

async function readCanvas(db: D1Database, projectId: string): Promise<CanvasBoard | null> {
  const row = await db.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1").bind(projectId).first<CanvasRow>();
  if (!row) return null;
  try { return parseCanvasBoard(JSON.parse(row.board_json)); }
  catch { return null; }
}

canvasRoutes.get("/projects/:id/canvas", async (c) => {
  const projectId = c.req.param("id");
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);
  return c.json({ board: await readCanvas(c.env.DB, projectId) });
});

canvasRoutes.post("/projects/:id/canvas/library-assets", async (c) => {
  const body: { assetId?: unknown; x?: unknown; y?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.assetId !== "string" || !body.assetId) return c.json({ error: "library_asset_id_required" }, 400);
  const hasPosition = typeof body.x === "number" && Number.isFinite(body.x) && typeof body.y === "number" && Number.isFinite(body.y);
  const position = hasPosition ? { x: body.x as number, y: body.y as number } : null;
  const result = await appendLibraryAssetToProjectCanvas(c.env.DB, c.req.param("id"), body.assetId, position);
  if ("error" in result) return c.json({ error: result.error }, result.error === "project_not_found" ? 404 : 400);
  return c.json({ ok: true, board: result.board, node: result.node, updatedAt: result.updatedAt }, 201);
});

canvasRoutes.put("/projects/:id/canvas", async (c) => {
  const projectId = c.req.param("id");
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);
  const body: { board?: unknown } = await c.req.json().catch(() => ({}));
  const board = parseCanvasBoard(body.board);
  if (!board) return c.json({ error: "invalid_canvas_board" }, 400);

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO project_canvases(project_id,board_json,version,updated_at) VALUES(?1,?2,2,?3)
     ON CONFLICT(project_id) DO UPDATE SET board_json=excluded.board_json,version=2,updated_at=excluded.updated_at`,
  ).bind(projectId, JSON.stringify(board), now).run();

  return c.json({ ok: true, board, updatedAt: now });
});
