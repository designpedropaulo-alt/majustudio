export type LibraryKind = "generated_image" | "video" | "identity" | "prepared";
export type IdentityVariant = "face" | "half_body" | "full_body" | "back" | "identity_board";
export type IdentityRole = "face_close" | "expression_angle" | "full_body" | "back" | "identity_board";
export type LibrarySourceType = "upload" | "generated" | "prepared" | "identity" | "unknown";

export type LibraryAsset = {
  id: string;
  name: string;
  kind: LibraryKind;
  identityVariant: IdentityVariant | null;
  identityRole: IdentityRole | null;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number | null;
  createdAt: string;
  url: string;
  favorite: boolean;
  sourceType: LibrarySourceType;
  sourceRef: string | null;
};

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "mov", "m4v", "webm"]);

export function inferLibraryMediaKind(name: string, mimeType: string): "image" | "video" | null {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (normalizedMime.startsWith("image/")) return "image";
  if (normalizedMime.startsWith("video/")) return "video";
  const extension = name.includes(".") ? name.split(".").pop()?.toLowerCase() ?? "" : "";
  if (IMAGE_EXTENSIONS.has(extension)) return "image";
  if (VIDEO_EXTENSIONS.has(extension)) return "video";
  return null;
}

export function normalizeLibraryKind(value: unknown): LibraryKind | null {
  return value === "generated_image" || value === "video" || value === "identity" || value === "prepared" ? value : null;
}

export function normalizeIdentityVariant(value: unknown): IdentityVariant | null {
  return value === "face" || value === "half_body" || value === "full_body" || value === "back" || value === "identity_board" ? value : null;
}

export function normalizeIdentityRole(value: unknown): IdentityRole | null {
  return value === "face_close" || value === "expression_angle" || value === "full_body" || value === "back" || value === "identity_board" ? value : null;
}

export function normalizeLibrarySourceType(value: unknown): LibrarySourceType | null {
  return value === "upload" || value === "generated" || value === "prepared" || value === "identity" || value === "unknown" ? value : null;
}

export function identityVariantForRole(role: IdentityRole): IdentityVariant {
  if (role === "face_close" || role === "expression_angle") return "face";
  return role;
}

export function normalizeLibraryName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length > 120) return null;
  return normalized;
}
