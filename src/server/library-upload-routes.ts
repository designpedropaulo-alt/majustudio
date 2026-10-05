import { Hono } from "hono";
import { identityVariantForRole, inferLibraryMediaKind, normalizeIdentityRole, normalizeLibraryKind, normalizeLibraryName } from "../shared/library";
import { drainStorageCleanupQueue } from "./storage-cleanup";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };

export const libraryUploadRoutes = new Hono<{ Bindings: Bindings }>();

libraryUploadRoutes.post("/library", async (c) => {
  await drainStorageCleanupQueue(c.env);
  const form = await c.req.formData();
  const file = form.get("file");
  const kind = normalizeLibraryKind(form.get("kind"));
  const identityRole = normalizeIdentityRole(form.get("identityRole"));
  const identityVariant = identityRole ? identityVariantForRole(identityRole) : null;
  const requestedName = normalizeLibraryName(form.get("name"));

  if (!(file instanceof File) || !kind) return c.json({ error: "invalid_library_upload" }, 400);
  if (kind === "identity" && !identityRole) return c.json({ error: "identity_role_required" }, 400);
  if (kind !== "identity" && identityRole) return c.json({ error: "identity_role_not_allowed" }, 400);
  if (file.size <= 0 || file.size > 50 * 1024 * 1024) return c.json({ error: "invalid_file_size" }, 400);

  const mediaKind = inferLibraryMediaKind(file.name, file.type);
  if (kind === "video" && mediaKind !== "video") return c.json({ error: "video_required" }, 400);
  if (kind !== "video" && mediaKind !== "image") return c.json({ error: "image_required" }, 400);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const name = requestedName ?? normalizeLibraryName(file.name) ?? "Arquivo";
  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : undefined;
  const rolePath = identityRole ? `/${identityRole}` : "";
  const key = `library/${kind}${rolePath}/${id}${extension ? `.${extension}` : ""}`;
  const buffer = await file.arrayBuffer();
  const sourceType = kind === "identity" ? "identity" : kind === "prepared" ? "prepared" : "upload";

  await c.env.MEDIA.put(key, buffer, {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
  });

  try {
    await c.env.DB.prepare(
      `INSERT INTO library_assets (id, name, kind, identity_variant, identity_role, mime_type, size_bytes, r2_key, created_at, favorite, source_type, source_ref)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?10, NULL)`
    )
      .bind(id, name, kind, identityVariant, identityRole, file.type || "application/octet-stream", file.size, key, now, sourceType)
      .run();
  } catch (error) {
    await c.env.MEDIA.delete(key);
    throw error;
  }

  return c.json({
    asset: {
      id,
      name,
      kind,
      identityVariant,
      identityRole,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      createdAt: now,
      url: `/api/library/${id}/content`,
      favorite: false,
      sourceType,
      sourceRef: null,
    },
  }, 201);
});
