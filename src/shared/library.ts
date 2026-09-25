export type LibraryKind = "generated_image" | "video" | "identity";
export type IdentityVariant = "face" | "half_body" | "full_body" | "back" | "identity_board";

export type LibraryAsset = {
  id: string;
  name: string;
  kind: LibraryKind;
  identityVariant: IdentityVariant | null;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  url: string;
};

export function normalizeLibraryKind(value: unknown): LibraryKind | null {
  return value === "generated_image" || value === "video" || value === "identity" ? value : null;
}

export function normalizeIdentityVariant(value: unknown): IdentityVariant | null {
  return value === "face" || value === "half_body" || value === "full_body" || value === "back" || value === "identity_board" ? value : null;
}

export function normalizeLibraryName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length > 120) return null;
  return normalized;
}
