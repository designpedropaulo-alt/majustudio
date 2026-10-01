import { Hono } from "hono";
import { projectPreviewFromBoardJson } from "./project-preview";

type Bindings = { DB: D1Database };
type PreviewRow = { project_id: string; board_json: string | null };

export const projectPreviewRoutes = new Hono<{ Bindings: Bindings }>();

projectPreviewRoutes.get("/projects/previews", async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT p.id AS project_id, pc.board_json
     FROM projects p
     LEFT JOIN project_canvases pc ON pc.project_id = p.id
     ORDER BY p.updated_at DESC`
  ).all<PreviewRow>();

  return c.json({
    previews: (result.results ?? []).map((row) => ({
      projectId: row.project_id,
      preview: projectPreviewFromBoardJson(row.board_json),
    })),
  });
});
