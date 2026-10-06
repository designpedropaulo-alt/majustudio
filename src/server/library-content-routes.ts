import { Hono } from "hono";
import { drainStorageCleanupQueue, queueStorageCleanup } from "./storage-cleanup";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };
type LibraryBlobRow = { id: string; r2_key: string; mime_type: string };

export const libraryContentRoutes = new Hono<{ Bindings: Bindings }>();

libraryContentRoutes.get("/library/:id/content", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT id,r2_key,mime_type FROM library_assets WHERE id=?1",
  ).bind(c.req.param("id")).first<LibraryBlobRow>();
  if (!row) return c.json({ error: "asset_not_found" }, 404);

  const rangeHeader = c.req.header("range");
  if (rangeHeader && row.mime_type.startsWith("video/")) {
    const head = await c.env.MEDIA.head(row.r2_key);
    if (!head) return c.json({ error: "asset_blob_not_found" }, 404);
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const size = head.size;
      const requestedStart = match[1] ? Number(match[1]) : null;
      const requestedEnd = match[2] ? Number(match[2]) : null;
      let start = requestedStart ?? 0;
      let end = requestedEnd ?? (size - 1);

      if (requestedStart === null && requestedEnd !== null) {
        const suffixLength = Math.min(requestedEnd, size);
        start = Math.max(0, size - suffixLength);
        end = size - 1;
      }

      if (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 0 &&
        end >= start &&
        start < size
      ) {
        end = Math.min(end, size - 1);
        const length = end - start + 1;
        const object = await c.env.MEDIA.get(row.r2_key, { range: { offset: start, length } });
        if (!object) return c.json({ error: "asset_blob_not_found" }, 404);

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        if (!headers.has("content-type")) headers.set("content-type", row.mime_type);
        headers.set("etag", object.httpEtag);
        headers.set("cache-control", "private, max-age=3600");
        headers.set("accept-ranges", "bytes");
        headers.set("content-range", `bytes ${start}-${end}/${size}`);
        headers.set("content-length", String(length));
        return new Response(object.body, { status: 206, headers });
      }

      return new Response(null, {
        status: 416,
        headers: {
          "accept-ranges": "bytes",
          "content-range": `bytes */${size}`,
        },
      });
    }
  }

  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "asset_blob_not_found" }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("content-type")) headers.set("content-type", row.mime_type);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "private, max-age=3600");
  if (row.mime_type.startsWith("video/")) headers.set("accept-ranges", "bytes");
  return new Response(object.body, { headers });
});

libraryContentRoutes.delete("/library/:id", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT id,r2_key,mime_type FROM library_assets WHERE id=?1",
  ).bind(c.req.param("id")).first<LibraryBlobRow>();
  if (!row) return c.json({ error: "asset_not_found" }, 404);

  const now = new Date().toISOString();
  await c.env.DB.batch([
    queueStorageCleanup(c.env.DB, row.r2_key, now),
    c.env.DB.prepare("DELETE FROM library_assets WHERE id=?1").bind(row.id),
  ]);
  await drainStorageCleanupQueue(c.env);
  return c.json({ ok: true });
});
