import { Hono, type Handler } from "hono";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };
type TokenRow = {
  r2_key: string;
  mime_type: string;
  expires_at: string;
};

export const providerMediaRoutes = new Hono<{ Bindings: Bindings }>();

providerMediaRoutes.post("/provider-callback/poyo", async (c) => {
  await c.req.text().catch(() => "");
  return new Response(null, { status: 204 });
});

const providerMediaHead: Handler<{ Bindings: Bindings }> = async (c) => {
  const token = c.req.param("token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return new Response(null, { status: 404 });

  const row = await c.env.DB.prepare(
    "SELECT r2_key,mime_type,expires_at FROM provider_media_tokens WHERE token=?1",
  ).bind(token).first<TokenRow>();
  if (!row || Date.parse(row.expires_at) <= Date.now()) {
    if (row) await c.env.DB.prepare("DELETE FROM provider_media_tokens WHERE token=?1").bind(token).run();
    return new Response(null, { status: 404 });
  }

  const object = await c.env.MEDIA.head(row.r2_key);
  if (!object) return new Response(null, { status: 404 });
  const headers = new Headers({
    "content-type": row.mime_type,
    "content-length": String(object.size),
    "cache-control": "public, max-age=60",
  });
  if (row.mime_type.startsWith("video/")) headers.set("accept-ranges", "bytes");
  return new Response(null, { status: 200, headers });
};

providerMediaRoutes.on("HEAD", "/provider-media/:token", providerMediaHead);
providerMediaRoutes.on("HEAD", "/provider-media/:token/:filename", providerMediaHead);

const providerMediaGet: Handler<{ Bindings: Bindings }> = async (c) => {
  const token = c.req.param("token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return c.json({ error: "media_token_invalid" }, 404);

  const row = await c.env.DB.prepare(
    "SELECT r2_key,mime_type,expires_at FROM provider_media_tokens WHERE token=?1",
  ).bind(token).first<TokenRow>();
  if (!row || Date.parse(row.expires_at) <= Date.now()) {
    if (row) await c.env.DB.prepare("DELETE FROM provider_media_tokens WHERE token=?1").bind(token).run();
    return c.json({ error: "media_token_expired" }, 404);
  }

  const rangeHeader = c.req.header("range");
  if (rangeHeader && row.mime_type.startsWith("video/")) {
    const head = await c.env.MEDIA.head(row.r2_key);
    if (!head) return c.json({ error: "media_not_found" }, 404);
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
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= start && start < size) {
        end = Math.min(end, size - 1);
        const length = end - start + 1;
        const object = await c.env.MEDIA.get(row.r2_key, { range: { offset: start, length } });
        if (!object) return c.json({ error: "media_not_found" }, 404);
        return new Response(object.body, {
          status: 206,
          headers: {
            "content-type": row.mime_type,
            "accept-ranges": "bytes",
            "content-range": `bytes ${start}-${end}/${size}`,
            "content-length": String(length),
            "cache-control": "public, max-age=60",
          },
        });
      }
      return new Response(null, {
        status: 416,
        headers: { "accept-ranges": "bytes", "content-range": `bytes */${size}` },
      });
    }
  }

  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "media_not_found" }, 404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("content-type", row.mime_type);
  headers.set("content-length", String(object.size));
  headers.set("cache-control", "public, max-age=60");
  if (row.mime_type.startsWith("video/")) headers.set("accept-ranges", "bytes");
  return new Response(object.body, { headers });
};

providerMediaRoutes.get("/provider-media/:token", providerMediaGet);
providerMediaRoutes.get("/provider-media/:token/:filename", providerMediaGet);
