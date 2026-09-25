import { Hono } from "hono";
import { normalizeProjectName } from "../shared/projects";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
};

type ProjectRow = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

const app = new Hono<{ Bindings: Bindings }>();

function toProject(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

app.get("/api/health", (c) =>
  c.json({ ok: true, service: "majustudio" })
);

app.get("/api/health/infra", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  await c.env.MEDIA.head("__majustudio_healthcheck__");

  return c.json({
    ok: row?.ok === 1,
    service: "majustudio",
    d1: row?.ok === 1,
    r2: true,
  });
});

app.get("/api/projects", async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT id, name, created_at, updated_at
     FROM projects
     ORDER BY updated_at DESC`
  ).all<ProjectRow>();

  return c.json({ projects: (result.results ?? []).map(toProject) });
});

app.get("/api/projects/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT id, name, created_at, updated_at
     FROM projects
     WHERE id = ?1`
  )
    .bind(c.req.param("id"))
    .first<ProjectRow>();

  if (!row) return c.json({ error: "project_not_found" }, 404);
  return c.json({ project: toProject(row) });
});

app.post("/api/projects", async (c) => {
  const body: { name?: unknown } = await c.req.json<{ name?: unknown }>().catch(() => ({}));
  const name = normalizeProjectName(body.name);

  if (!name) return c.json({ error: "invalid_project_name" }, 400);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO projects (id, name, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4)`
  )
    .bind(id, name, now, now)
    .run();

  return c.json({
    project: { id, name, createdAt: now, updatedAt: now },
  }, 201);
});

app.patch("/api/projects/:id", async (c) => {
  const body: { name?: unknown } = await c.req.json<{ name?: unknown }>().catch(() => ({}));
  const name = normalizeProjectName(body.name);

  if (!name) return c.json({ error: "invalid_project_name" }, 400);

  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE projects
     SET name = ?1, updated_at = ?2
     WHERE id = ?3`
  )
    .bind(name, now, c.req.param("id"))
    .run();

  if (!result.meta.changes) return c.json({ error: "project_not_found" }, 404);
  return c.json({ ok: true, name, updatedAt: now });
});

app.delete("/api/projects/:id", async (c) => {
  const result = await c.env.DB.prepare("DELETE FROM projects WHERE id = ?1")
    .bind(c.req.param("id"))
    .run();

  if (!result.meta.changes) return c.json({ error: "project_not_found" }, 404);
  return c.json({ ok: true });
});

export default app;
