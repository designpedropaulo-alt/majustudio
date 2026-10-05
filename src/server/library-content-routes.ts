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
  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "asset_blob_not_found" }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("content-type")) headers.set("content-type", row.mime_type);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "private, max-age=3600");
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
