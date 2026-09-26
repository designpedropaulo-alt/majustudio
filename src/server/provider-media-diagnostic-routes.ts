import { Hono } from "hono";
import { PROVIDER_MEDIA_PUBLIC_ORIGIN } from "./poyo";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  MAJUSTUDIO_PROVIDER_MEDIA_SECRET?: string;
};

const PROVIDER_MEDIA_TTL_SECONDS = 2 * 60 * 60;
export const providerMediaDiagnosticRoutes = new Hono<{ Bindings: Bindings }>();

function base64Url(bytes: ArrayBuffer) {
  let text = "";
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hmac(secret: string, payload: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64Url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}

async function publicSignedUrl(secret: string, assetId: string) {
  const exp = Math.floor(Date.now() / 1000) + PROVIDER_MEDIA_TTL_SECONDS;
  const sig = await hmac(secret, `${assetId}:${exp}`);
  return `${PROVIDER_MEDIA_PUBLIC_ORIGIN}/api/provider-media/${encodeURIComponent(assetId)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

providerMediaDiagnosticRoutes.get("/provider-media-diagnostic/dna", async (c) => {
  const secret = c.env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET;
  if (!secret) return c.json({ error: "provider_media_secret_not_configured" }, 503);

  const row = await c.env.DB.prepare(
    `SELECT d.identity_board_asset_id AS asset_id, la.mime_type, la.size_bytes, la.r2_key
     FROM dna_profiles d
     JOIN library_assets la ON la.id=d.identity_board_asset_id
     WHERE d.id='maju'`,
  ).first<{ asset_id: string; mime_type: string; size_bytes: number; r2_key: string }>();
  if (!row?.asset_id) return c.json({ error: "dna_identity_board_not_found" }, 404);

  const r2 = await c.env.MEDIA.head(row.r2_key);
  const url = await publicSignedUrl(secret, row.asset_id);
  const [head, get] = await Promise.all([
    fetch(url, { method: "HEAD", redirect: "manual" }),
    fetch(url, { method: "GET", redirect: "manual" }),
  ]);
  if (get.body) await get.body.cancel();

  return c.json({
    assetId: row.asset_id,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    r2Key: row.r2_key,
    r2Exists: !!r2,
    r2Size: r2?.size ?? null,
    r2ContentType: r2?.httpMetadata?.contentType ?? null,
    head: {
      status: head.status,
      contentType: head.headers.get("content-type"),
      contentLength: head.headers.get("content-length"),
      location: head.headers.get("location"),
    },
    get: {
      status: get.status,
      contentType: get.headers.get("content-type"),
      contentLength: get.headers.get("content-length"),
      location: get.headers.get("location"),
    },
  });
});
