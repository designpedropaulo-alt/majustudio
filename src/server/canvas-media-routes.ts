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
type FrameRow = { frame_asset_id: string; r2_key: string };

export const canvasMediaRoutes = new Hono<{ Bindings: Bindings }>();

function inferVideoMime(file: File): string | null {
  if (["video/mp4", "video/quicktime", "video/x-m4v"].includes(file.type)) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".mp4")) return "video/mp4";
  if (name.endsWith(".mov")) return "video/quicktime";
  if (name.endsWith(".m4v")) return "video/x-m4v";
  return null;
}

function clientDuration(form: FormData) {
  const raw = form.get("durationSeconds");
  if (typeof raw !== "string" || !raw.trim()) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && value <= 3600 ? value : null;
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

function parseByteRange(value: string, size: number): { offset: number; length: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match) return null;

  const startText = match[1];
  const endText = match[2];
  if (!startText && !endText) return null;

  let start: number;
  let end: number;

  if (!startText) {
    const suffixLength = Number(endText);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(startText);
    end = endText ? Number(endText) : size - 1;
    if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
    if (start < 0 || start >= size || end < start) return null;
    end = Math.min(end, size - 1);
  }

  return { offset: start, length: end - start + 1, end };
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
  let frame: File | null = null;
  let frameBuffer: ArrayBuffer | null = null;

  if (mediaKind === "video") {
    mimeType = videoMime!;
    if (!looksLikeIsoBaseMedia(buffer)) return c.json({ error: "invalid_video_content" }, 415);
    durationSeconds = extractIsoDurationSeconds(buffer) ?? clientDuration(form);
    if (durationSeconds == null) return c.json({ error: "video_duration_unavailable" }, 422);

    const candidate = form.get("frame");
    if (candidate instanceof File) {
      if (!candidate.type.startsWith("image/") || candidate.size <= 0 || candidate.size > 10 * 1024 * 1024) {
        return c.json({ error: "invalid_video_source_frame" }, 422);
      }
      frame = candidate;
      frameBuffer = await frame.arrayBuffer();
    }
  }

  const id = crypto.randomUUID();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_") || id;
  const key = `canvas-input/${projectId}/${id}-${safeName}`;
  const now = new Date().toISOString();
  const frameId = frame ? crypto.randomUUID() : null;
  const frameName = frame?.name.replace(/[^a-zA-Z0-9._-]/g, "_") || `${id}-source-frame.jpg`;
  const frameKey = frameId ? `canvas-input/${projectId}/${frameId}-${frameName}` : null;

  await c.env.MEDIA.put(key, buffer, { httpMetadata: { contentType: mimeType } });
  if (frame && frameBuffer && frameKey) {
    await c.env.MEDIA.put(frameKey, frameBuffer, { httpMetadata: { contentType: frame.type || "image/jpeg" } });
  }

  try {
    const statements = [
      c.env.DB.prepare(
        `INSERT INTO canvas_input_assets(id,project_id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)`,
      ).bind(id, projectId, file.name || safeName, mediaKind, mimeType, file.size, key, durationSeconds, now),
    ];
    if (frame && frameId && frameKey) {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO canvas_input_assets(id,project_id,name,media_kind,mime_type,size_bytes,r2_key,duration_seconds,created_at)
           VALUES(?1,?2,?3,'image',?4,?5,?6,NULL,?7)`,
        ).bind(frameId, projectId, frame.name || frameName, frame.type || "image/jpeg", frame.size, frameKey, now),
      );
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO canvas_asset_frames(video_asset_id,frame_asset_id,created_at) VALUES(?1,?2,?3)`,
        ).bind(id, frameId, now),
      );
    }
    await c.env.DB.batch(statements);
  } catch (error) {
    await c.env.MEDIA.delete(key);
    if (frameKey) await c.env.MEDIA.delete(frameKey);
    throw error;
  }

  const row = await c.env.DB.prepare("SELECT * FROM canvas_input_assets WHERE id=?1").bind(id).first<InputRow>();
  return c.json({
    asset: row ? toAsset(row) : null,
    frameAsset: frameId ? { id: frameId, url: `/api/assets/${frameId}/content` } : null,
  }, 201);
});

canvasMediaRoutes.get("/canvas-assets/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM canvas_input_assets WHERE id=?1").bind(c.req.param("id")).first<InputRow>();
  if (!row) return c.json({ error: "canvas_asset_not_found" }, 404);
  return c.json({ asset: toAsset(row) });
});

canvasMediaRoutes.delete("/canvas-assets/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM canvas_input_assets WHERE id=?1").bind(c.req.param("id")).first<InputRow>();
  if (!row) return c.json({ error: "canvas_asset_not_found" }, 404);
  const frame = row.media_kind === "video"
    ? await c.env.DB.prepare(
      `SELECT f.frame_asset_id,a.r2_key FROM canvas_asset_frames f JOIN canvas_input_assets a ON a.id=f.frame_asset_id WHERE f.video_asset_id=?1`,
    ).bind(row.id).first<FrameRow>()
    : null;

  const now = new Date().toISOString();
  const statements = [queueStorageCleanup(c.env.DB, row.r2_key, now)];
  if (frame) {
    statements.push(queueStorageCleanup(c.env.DB, frame.r2_key, now));
    statements.push(c.env.DB.prepare("DELETE FROM canvas_input_assets WHERE id=?1").bind(frame.frame_asset_id));
  }
  statements.push(c.env.DB.prepare("DELETE FROM canvas_input_assets WHERE id=?1").bind(row.id));
  await c.env.DB.batch(statements);
  await drainStorageCleanupQueue(c.env);
  return c.json({ ok: true });
});

canvasMediaRoutes.get("/assets/:id/content", async (c) => {
  const id = c.req.param("id");
  const input = await c.env.DB.prepare("SELECT r2_key,mime_type FROM canvas_input_assets WHERE id=?1").bind(id).first<LibraryMediaRow>();
  const media = input ?? await c.env.DB.prepare("SELECT r2_key,mime_type FROM library_assets WHERE id=?1").bind(id).first<LibraryMediaRow>();
  if (!media) return c.text("Not found", 404);

  const metadata = await c.env.MEDIA.head(media.r2_key);
  if (!metadata) return c.text("Not found", 404);

  const headers = new Headers();
  metadata.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) headers.set("Content-Type", media.mime_type);
  headers.set("Cache-Control", "private, max-age=600");
  headers.set("Accept-Ranges", "bytes");

  const rangeHeader = c.req.header("Range");
  if (rangeHeader) {
    const range = parseByteRange(rangeHeader, metadata.size);
    if (!range) {
      headers.set("Content-Range", `bytes */${metadata.size}`);
      return new Response(null, { status: 416, headers });
    }
    const object = await c.env.MEDIA.get(media.r2_key, { range: { offset: range.offset, length: range.length } });
    if (!object) return c.text("Not found", 404);
    headers.set("Content-Range", `bytes ${range.offset}-${range.end}/${metadata.size}`);
    headers.set("Content-Length", String(range.length));
    return new Response(object.body, { status: 206, headers });
  }

  const object = await c.env.MEDIA.get(media.r2_key);
  if (!object) return c.text("Not found", 404);
  headers.set("Content-Length", String(metadata.size));
  return new Response(object.body, { status: 200, headers });
});
