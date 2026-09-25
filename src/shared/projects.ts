export type Project = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export function normalizeProjectName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  if (normalized.length < 1 || normalized.length > 80) return null;
  return normalized;
}
