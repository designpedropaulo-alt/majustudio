import { Hono } from "hono";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  MAJUSTUDIO_PROVIDER_MEDIA_SECRET?: string;
};

type MediaRow = { id: string; r2_key: string; mime_type: string; size_bytes: number };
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

async function signedPath(secret: string, assetId: string) {
  const exp = Math.floor(Date.now() / 1000) + PROVIDER_MEDIA_TTL_SECONDS;
  const sig = await hmac(secret, `${assetId}:${exp}`);
  return `/api/provider-media/${encodeURIComponent(assetId)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

async function verify(secret: string, assetId: string, expRaw: string | undefined, sig: string | undefined) {
  const exp = Number(expRaw);
  const now = Math.floor(Date.now() / 1000);
  if (!sig || !Number.isFinite(exp) || exp < now || exp > now + PROVIDER_MEDIA_TTL_SECONDS + 60) return false;
  return sig === await hmac(secret, `${assetId}:${exp}`);
}

async function findMedia(db: D1Database, id: string): Promise<MediaRow | null> {
  const input = await db.prepare(
    `SELECT id,r2_key,mime_type,size_bytes FROM canvas_input_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>();
  if (input) return input;
  return await db.prepare(
    `SELECT id,r2_key,mime_type,size_bytes FROM library_assets WHERE id=?1`,
  ).bind(id).first<MediaRow>();
}

providerMediaDiagnosticRoutes.get("/provider-media-authorize/:id", async (c) => {
  const secret = c.env.MAJUSTUDIO_PROVIDER_MEDIA_SECRET;
  if (!secret) return c.json({ error: "provider_media_secret_not_configured" }, 503);
  const id = c.req.param("id");
  if (!(await verify(secret, id, c.req.query("exp"), c.req.query("sig")))) {
    return c.json({ error: "forbidden" }, 403);
  }
  const media = await findMedia(c.env.DB, id);
  if (!media) return c.json({ error: "media_not_found" }, 404);
  return c.json({ id: media.id, r2Key: media.r2_key, mimeType: media.mime_type, sizeBytes: media.size_bytes });
});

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
  return c.json({
    assetId: row.asset_id,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    r2Key: row.r2_key,
    r2Exists: !!r2,
    r2Size: r2?.size ?? null,
    r2ContentType: r2?.httpMetadata?.contentType ?? null,
    signedPath: await signedPath(secret, row.asset_id),
  });
});

providerMediaDiagnosticRoutes.get("/provider-media-diagnostic/latest-generation", async (c) => {
  const run = await c.env.DB.prepare(
    `SELECT id,kind,engine,status,progress,stage,error_code,error_message,created_at,updated_at,completed_at
     FROM generation_runs
     ORDER BY created_at DESC
     LIMIT 1`,
  ).first<{
    id: string; kind: string; engine: string; status: string; progress: number; stage: string;
    error_code: string | null; error_message: string | null; created_at: string; updated_at: string; completed_at: string | null;
  }>();
  if (!run) return c.json({ error: "generation_run_not_found" }, 404);

  const items = await c.env.DB.prepare(
    `SELECT id,ordinal,status,progress,stage,provider_job_id,error_code,error_message,request_json,created_at,updated_at,completed_at
     FROM generation_items
     WHERE run_id=?1
     ORDER BY ordinal ASC`,
  ).bind(run.id).all<{
    id: string; ordinal: number; status: string; progress: number; stage: string; provider_job_id: string | null;
    error_code: string | null; error_message: string | null; request_json: string; created_at: string; updated_at: string; completed_at: string | null;
  }>();

  return c.json({
    run: {
      id: run.id,
      kind: run.kind,
      engine: run.engine,
      status: run.status,
      progress: run.progress,
      stage: run.stage,
      errorCode: run.error_code,
      errorMessage: run.error_message,
      createdAt: run.created_at,
      updatedAt: run.updated_at,
      completedAt: run.completed_at,
    },
    items: (items.results ?? []).map((item) => {
      let request: any = {};
      try { request = JSON.parse(item.request_json); } catch {}
      return {
        id: item.id,
        ordinal: item.ordinal,
        status: item.status,
        progress: item.progress,
        stage: item.stage,
        providerJobId: item.provider_job_id,
        errorCode: item.error_code,
        errorMessage: item.error_message,
        prompt: typeof request?.prompt === "string" ? request.prompt : null,
        controls: request?.controls ?? null,
        references: Array.isArray(request?.references) ? request.references.map((ref: any) => ({ role: ref?.role ?? null, assetId: ref?.assetId ?? null, sourceKind: ref?.sourceKind ?? null, name: ref?.name ?? null })) : [],
        dnaIdentityBoardAssetId: request?.dna?.authorityAssetIds?.identityBoard ?? null,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
        completedAt: item.completed_at,
      };
    }),
  });
});
