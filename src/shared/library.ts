export type LibraryKind = "generated_image" | "video" | "identity";

export type LibraryAsset = {
  id: string;
  name: string;
  kind: LibraryKind;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  url: string;
};

export function normalizeLibraryKind(value: unknown): LibraryKind | null {
  return value === "generated_image" || value === "video" || value === "identity" ? value : null;
}

export function normalizeLibraryName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length > 120) return null;
  return normalized;
}
