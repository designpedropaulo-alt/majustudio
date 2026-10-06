export type WorkspaceMode = "image" | "video";
export type WorkspaceRatio = "1:1" | "4:5" | "3:4" | "9:16" | "16:9";
export type WorkspaceResolution = "1K" | "2K" | "4K";

export type WorkspaceSettings = {
  mode: WorkspaceMode;
  ratio: WorkspaceRatio;
  resolution: WorkspaceResolution;
  quantity: 1 | 2 | 3 | 4;
};

export type WorkspaceViewport = {
  x: number;
  y: number;
  zoom: number;
};

export type WorkspaceAssetNode = {
  id: string;
  type: "asset";
  x: number;
  y: number;
  assetId: string;
  name: string;
  mediaKind: "image" | "video";
};

export type WorkspaceDnaNode = {
  id: string;
  type: "dna";
  x: number;
  y: number;
  profileId: "maju";
  name: "MAJU";
  identityBoardAssetId: string | null;
};

export type WorkspaceNode = WorkspaceAssetNode | WorkspaceDnaNode;

export type WorkspaceSnapshot = {
  version: 1;
  prompt: string;
  settings: WorkspaceSettings;
  viewport: WorkspaceViewport;
  nodes: WorkspaceNode[];
};

export const EMPTY_WORKSPACE_SNAPSHOT: WorkspaceSnapshot = {
  version: 1,
  prompt: "",
  settings: {
    mode: "image",
    ratio: "1:1",
    resolution: "2K",
    quantity: 3,
  },
  viewport: { x: 0, y: 0, zoom: 1 },
  nodes: [],
};

const RATIOS = new Set<WorkspaceRatio>(["1:1", "4:5", "3:4", "9:16", "16:9"]);
const RESOLUTIONS = new Set<WorkspaceResolution>(["1K", "2K", "4K"]);

function cleanId(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized && normalized.length <= 120 ? normalized : null;
}

function cleanName(value: unknown, max = 120) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized && normalized.length <= max ? normalized : null;
}

function finiteCoordinate(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 100000 ? value : null;
}

export function normalizeWorkspaceSnapshot(value: unknown): WorkspaceSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  if (source.version !== 1) return null;

  const prompt = typeof source.prompt === "string" && source.prompt.length <= 12000 ? source.prompt : null;
  if (prompt === null) return null;

  const rawSettings = source.settings;
  if (!rawSettings || typeof rawSettings !== "object") return null;
  const settingsSource = rawSettings as Record<string, unknown>;
  const mode = settingsSource.mode === "image" || settingsSource.mode === "video" ? settingsSource.mode : null;
  const ratio = typeof settingsSource.ratio === "string" && RATIOS.has(settingsSource.ratio as WorkspaceRatio)
    ? settingsSource.ratio as WorkspaceRatio
    : null;
  const resolution = typeof settingsSource.resolution === "string" && RESOLUTIONS.has(settingsSource.resolution as WorkspaceResolution)
    ? settingsSource.resolution as WorkspaceResolution
    : null;
  const quantity = settingsSource.quantity === 1 || settingsSource.quantity === 2 || settingsSource.quantity === 3 || settingsSource.quantity === 4
    ? settingsSource.quantity
    : null;
  if (!mode || !ratio || !resolution || !quantity) return null;

  const rawViewport = source.viewport;
  if (!rawViewport || typeof rawViewport !== "object") return null;
  const viewportSource = rawViewport as Record<string, unknown>;
  const x = finiteCoordinate(viewportSource.x);
  const y = finiteCoordinate(viewportSource.y);
  const zoom = typeof viewportSource.zoom === "number" && Number.isFinite(viewportSource.zoom) && viewportSource.zoom >= .25 && viewportSource.zoom <= 2
    ? viewportSource.zoom
    : null;
  if (x === null || y === null || zoom === null) return null;

  if (!Array.isArray(source.nodes) || source.nodes.length > 200) return null;
  const nodes: WorkspaceNode[] = [];
  const ids = new Set<string>();

  for (const rawNode of source.nodes) {
    if (!rawNode || typeof rawNode !== "object") return null;
    const nodeSource = rawNode as Record<string, unknown>;
    const id = cleanId(nodeSource.id);
    const nodeX = finiteCoordinate(nodeSource.x);
    const nodeY = finiteCoordinate(nodeSource.y);
    if (!id || ids.has(id) || nodeX === null || nodeY === null) return null;
    ids.add(id);

    if (nodeSource.type === "asset") {
      const assetId = cleanId(nodeSource.assetId);
      const name = cleanName(nodeSource.name);
      const mediaKind = nodeSource.mediaKind === "image" || nodeSource.mediaKind === "video" ? nodeSource.mediaKind : null;
      if (!assetId || !name || !mediaKind) return null;
      nodes.push({ id, type: "asset", x: nodeX, y: nodeY, assetId, name, mediaKind });
      continue;
    }

    if (nodeSource.type === "dna") {
      if (nodeSource.profileId !== "maju" || nodeSource.name !== "MAJU") return null;
      const board = nodeSource.identityBoardAssetId === null ? null : cleanId(nodeSource.identityBoardAssetId);
      if (nodeSource.identityBoardAssetId !== null && !board) return null;
      nodes.push({
        id,
        type: "dna",
        x: nodeX,
        y: nodeY,
        profileId: "maju",
        name: "MAJU",
        identityBoardAssetId: board,
      });
      continue;
    }

    return null;
  }

  return {
    version: 1,
    prompt,
    settings: { mode, ratio, resolution, quantity },
    viewport: { x, y, zoom },
    nodes,
  };
}
