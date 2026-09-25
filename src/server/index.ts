import { Hono } from "hono";
import { normalizeProjectName } from "../shared/projects";
import { normalizeIdentityVariant, normalizeLibraryKind, normalizeLibraryName } from "../shared/library";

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

type LibraryRow = {
  id: string;
  name: string;
  kind: "generated_image" | "video" | "identity";
  identity_variant: "face" | "half_body" | "full_body" | "back" | null;
  mime_type: string;
  size_bytes: number;
  r2_key: string;
  created_at: string;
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

function toLibraryAsset(row: LibraryRow) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    identityVariant: row.identity_variant,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
    url: `/api/library/${row.id}/content`,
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

app.get("/api/library", async (c) => {
  const kind = normalizeLibraryKind(c.req.query("kind"));
  const identityVariant = normalizeIdentityVariant(c.req.query("identityVariant"));
  const query = c.req.query("q")?.trim();

  let sql = `SELECT id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at FROM library_assets`;
  const values: string[] = [];
  const clauses: string[] = [];

  if (kind) {
    clauses.push(`kind = ?${values.length + 1}`);
    values.push(kind);
  }
  if (identityVariant) {
    clauses.push(`identity_variant = ?${values.length + 1}`);
    values.push(identityVariant);
  }
  if (query) {
    clauses.push(`LOWER(name) LIKE ?${values.length + 1}`);
    values.push(`%${query.toLowerCase()}%`);
  }
  if (clauses.length) sql += ` WHERE ${clauses.join(" AND ")}`;
  sql += ` ORDER BY created_at DESC`;

  const result = await c.env.DB.prepare(sql).bind(...values).all<LibraryRow>();
  return c.json({ assets: (result.results ?? []).map(toLibraryAsset) });
});

app.post("/api/library", async (c) => {
  const form = await c.req.formData();
  const file = form.get("file");
  const kind = normalizeLibraryKind(form.get("kind"));
  const identityVariant = normalizeIdentityVariant(form.get("identityVariant"));
  const requestedName = normalizeLibraryName(form.get("name"));

  if (!(file instanceof File) || !kind) return c.json({ error: "invalid_library_upload" }, 400);
  if (kind === "identity" && !identityVariant) return c.json({ error: "identity_variant_required" }, 400);
  if (kind !== "identity" && identityVariant) return c.json({ error: "identity_variant_not_allowed" }, 400);
  if (file.size <= 0 || file.size > 50 * 1024 * 1024) return c.json({ error: "invalid_file_size" }, 400);

  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (kind === "video" && !isVideo) return c.json({ error: "video_required" }, 400);
  if (kind !== "video" && !isImage) return c.json({ error: "image_required" }, 400);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const name = requestedName ?? normalizeLibraryName(file.name) ?? "Arquivo";
  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const variantPath = identityVariant ? `/${identityVariant}` : "";
  const key = `library/${kind}${variantPath}/${id}${extension ? `.${extension}` : ""}`;

  await c.env.MEDIA.put(key, file.stream(), {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
  });

  try {
    await c.env.DB.prepare(
      `INSERT INTO library_assets (id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    )
      .bind(id, name, kind, identityVariant, file.type || "application/octet-stream", file.size, key, now)
      .run();
  } catch (error) {
    await c.env.MEDIA.delete(key);
    throw error;
  }

  return c.json({
    asset: { id, name, kind, identityVariant, mimeType: file.type, sizeBytes: file.size, createdAt: now, url: `/api/library/${id}/content` },
  }, 201);
});

app.get("/api/library/:id/content", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at FROM library_assets WHERE id = ?1`
  ).bind(c.req.param("id")).first<LibraryRow>();

  if (!row) return c.json({ error: "asset_not_found" }, 404);
  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "asset_blob_not_found" }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "private, max-age=3600");
  return new Response(object.body, { headers });
});

app.delete("/api/library/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at FROM library_assets WHERE id = ?1`
  ).bind(c.req.param("id")).first<LibraryRow>();

  if (!row) return c.json({ error: "asset_not_found" }, 404);
  await c.env.MEDIA.delete(row.r2_key);
  await c.env.DB.prepare("DELETE FROM library_assets WHERE id = ?1").bind(row.id).run();
  return c.json({ ok: true });
});

export default app;
