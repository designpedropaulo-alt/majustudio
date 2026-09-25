import { Hono } from "hono";
import { extractIsoDurationSeconds, looksLikeIsoBaseMedia } from "./iso-media";
import { drainStorageCleanupQueue, queueStorageCleanup } from "./storage-cleanup";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };
type InputRow = {
  id: string;
  project_id: string;
  name: string;
  media_kind: "image" | "video";
  mime_type: string;
  size_bytes: number;
  r2_key: string;
  duration_seconds: number | null;
  created_at: string;
};
type LibraryMediaRow = { r2_key: string; mime_type: string };

export const canvasMediaRoutes = new Hono<{ Bindings: Bindings }>();

function inferVideoMime(file: File): string | null {
  if (["video/mp4", "video/quicktime", "video/x-m4v"].includes(file.type)) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".mp4")) return "video/mp4";
  if (name.endsWith(".mov")) return "video/quicktime";
  if (name.endsWith(".m4v")) return "video/x-m4v";
  return null;
}

async function projectExists(db: D1Database, projectId: string) {
  return !!(await db.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>());
}

function toAsset(row: InputRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    mediaKind: row.media_kind,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    url: `/api/assets/${row.id}/content`,
  };
}

canvasMediaRoutes.post("/canvas-assets", async (c) => {
  await drainStorageCleanupQueue(c.env);
  const form = await c.req.formData();
  const file = form.get("file");
  const projectId = typeof form.get("projectId") === "string" ? String(form.get("projectId")).trim() : "";
  if (!(file instanceof File) || !projectId) return c.json({ error: "invalid_canvas_asset_upload" }, 400);
  if (!(await projectExists(c.env.DB, projectId))) return c.json({ error: "project_not_found" }, 404);
  if (file.size <= 0 || file.size > 70 * 1024 * 1024) return c.json({ error: "invalid_file_size" }, 400);

  const isImage = file.type.startsWith("image/");
  const videoMime = inferVideoMime(file);
  if (!isImage && !videoMime) return c.json({ error: "image_or_video_required" }, 415);

  const buffer = await file.arrayBuffer();
  const mediaKind: InputRow["media_kind"] = isImage ? "image" : "video";
  let durationSeconds: number | null = null;
  let mimeType = file.type || "application/octet-stream";
  if (mediaKind === "video") {
    mimeType = videoMime!;
    if (!looksLikeIsoBaseMedia(buffer)) return c.json({ error: "invalid_video_content" }, 415);
    durationSeconds = extractIsoDurationSeconds(buffer);
    if (durationSeconds == null) return c.json({ error: "video_duration_unavailable" }, 422);
  }

  const id = crypto.randomUUID();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_") || id;
  const key = `canvas-input/${projectId}/${id}-${safeName}`;
  const now = new Date().toISOString();
  await c.env.MEDIA.put(key, buffer, { httpMetadata: { contentType: mimeType } });
  try {
    await c.env.DB.prepare(
      `INSERT INTO canvas_input_assets(id,project_id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at)
       VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)`,
    ).bind(id, projectId, file.name || safeName, mediaKind, mimeType, file.size, key, durationSeconds, now).run();
  } catch (error) {
    await c.env.MEDIA.delete(key);
    throw error;
  }

  const row = await c.env.DB.prepare("SELECT * FROM canvas_input_assets WHERE id=?1").bind(id).first<InputRow>();
  return c.json({ asset: row ? toAsset(row) : null }, 201);
});

canvasMediaRoutes.get("/canvas-assets/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM canvas_input_assets WHERE id=?1").bind(c.req.param("id")).first<InputRow>();
  if (!row) return c.json({ error: "canvas_asset_not_found" }, 404);
  return c.json({ asset: toAsset(row) });
});

canvasMediaRoutes.delete("/canvas-assets/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM canvas_input_assets WHERE id=?1").bind(c.req.param("id")).first<InputRow>();
  if (!row) return c.json({ error: "canvas_asset_not_found" }, 404);

  const now = new Date().toISOString();
  await c.env.DB.batch([
    queueStorageCleanup(c.env.DB, row.r2_key, now),
    c.env.DB.prepare("DELETE FROM canvas_input_assets WHERE id=?1").bind(row.id),
  ]);
  await drainStorageCleanupQueue(c.env);
  return c.json({ ok: true });
});

canvasMediaRoutes.get("/assets/:id/content", async (c) => {
  const id = c.req.param("id");
  const input = await c.env.DB.prepare("SELECT r2_key,mime_type FROM canvas_input_assets WHERE id=?1").bind(id).first<LibraryMediaRow>();
  const media = input ?? await c.env.DB.prepare("SELECT r2_key,mime_type FROM library_assets WHERE id=?1").bind(id).first<LibraryMediaRow>();
  if (!media) return c.text("Not found", 404);
  const object = await c.env.MEDIA.get(media.r2_key);
  if (!object) return c.text("Not found", 404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) headers.set("Content-Type", media.mime_type);
  headers.set("Cache-Control", "private, max-age=600");
  return new Response(object.body, { headers });
});
