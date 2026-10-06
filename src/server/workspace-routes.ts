import { Hono } from "hono";
import { normalizeWorkspaceSnapshot } from "../shared/workspace";

type Bindings = { DB: D1Database };
type WorkspaceRow = { snapshot_json: string; updated_at: string };

export const workspaceRoutes = new Hono<{ Bindings: Bindings }>();

workspaceRoutes.get("/projects/:id/workspace", async (c) => {
  const projectId = c.req.param("id");
  const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>();
  if (!project) return c.json({ error: "project_not_found" }, 404);

  const row = await c.env.DB.prepare(
    "SELECT snapshot_json,updated_at FROM project_workspaces WHERE project_id=?1",
  ).bind(projectId).first<WorkspaceRow>();

  if (!row) return c.json({ snapshot: null, updatedAt: null });

  try {
    const snapshot = normalizeWorkspaceSnapshot(JSON.parse(row.snapshot_json));
    if (!snapshot) return c.json({ error: "workspace_snapshot_invalid" }, 409);
    return c.json({ snapshot, updatedAt: row.updated_at });
  } catch {
    return c.json({ error: "workspace_snapshot_invalid" }, 409);
  }
});

workspaceRoutes.put("/projects/:id/workspace", async (c) => {
  const projectId = c.req.param("id");
  const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>();
  if (!project) return c.json({ error: "project_not_found" }, 404);

  const body: { snapshot?: unknown } = await c.req.json().catch(() => ({}));
  const snapshot = normalizeWorkspaceSnapshot(body.snapshot);
  if (!snapshot) return c.json({ error: "invalid_workspace_snapshot" }, 400);

  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO project_workspaces(project_id,version,snapshot_json,updated_at)
       VALUES(?1,1,?2,?3)
       ON CONFLICT(project_id) DO UPDATE SET
         version=1,
         snapshot_json=excluded.snapshot_json,
         updated_at=excluded.updated_at`,
    ).bind(projectId, JSON.stringify(snapshot), now),
    c.env.DB.prepare("UPDATE projects SET updated_at=?1 WHERE id=?2").bind(now, projectId),
  ]);

  return c.json({ ok: true, updatedAt: now });
});
