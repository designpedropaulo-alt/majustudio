import { DEFAULT_IMAGE_ANIMATION_CONFIG, parseImageAnimationConfig, type ImageAnimationConfig } from "./image-animation-config";
import { DEFAULT_IMAGE_GENERATION_CONFIG, parseImageGenerationConfig, type ImageGenerationConfig } from "./image-generation-config";
import { DEFAULT_MOTION_VIDEO_CONFIG, parseMotionVideoGenerationConfig, type MotionVideoGenerationConfig } from "./video-generation-config";

export type CanvasNodeKind =
  | "text"
  | "image"
  | "reference_batch"
  | "upload"
  | "dna"
  | "video_replicate"
  | "video_animate"
  | "result_image"
  | "result_batch"
  | "result_video"
  | "note";

export type CanvasEdgeRole =
  | "prompt"
  | "reference"
  | "composition"
  | "clothes"
  | "scene"
  | "face"
  | "body"
  | "identity"
  | "source"
  | "anchor"
  | "frame"
  | "batch"
  | "other"
  | "result";

export type CanvasImageMode = "free" | "preserve" | "replace";
export type CanvasIdentityMode = "maju" | "free";
export type CanvasRunStatus = "pending" | "claimed" | "running" | "completed" | "partial" | "failed" | "cancelled";
export type CanvasVideoEngine = "kling" | "seed";

export type CanvasPromptMention = {
  sourceNodeId: string;
  sourceKind: CanvasNodeKind;
  role: CanvasEdgeRole;
  label: string;
  assetId?: string;
};

export type CanvasReferenceItem = {
  id: string;
  name: string;
  assetId: string;
  assetUrl: string;
  role: Extract<CanvasEdgeRole, "reference" | "composition" | "clothes" | "scene" | "face" | "body" | "other">;
  instruction: string;
};

export type CanvasResultItem = {
  id: string;
  assetId: string;
  assetUrl: string;
  name?: string;
  status?: CanvasRunStatus;
};

export type CanvasNode = {
  id: string;
  kind: CanvasNodeKind;
  x: number;
  y: number;
  title: string;
  text: string;
  promptMentions?: CanvasPromptMention[];
  composition: Exclude<CanvasImageMode, "replace">;
  clothes: CanvasImageMode;
  scene: CanvasImageMode;
  identity: CanvasIdentityMode;
  assetId?: string;
  assetUrl?: string;
  assetMediaKind?: "image" | "video";
  videoPosterAssetId?: string;
  videoPosterUrl?: string;
  referenceItems?: CanvasReferenceItem[];
  resultItems?: CanvasResultItem[];
  videoEngine?: CanvasVideoEngine;
  videoDurationSeconds?: number;
  videoGenerationConfig?: MotionVideoGenerationConfig;
  imageAnimationConfig?: ImageAnimationConfig;
  estimatedCredits?: number | null;
  actualCredits?: number | null;
  imageGenerationConfig?: ImageGenerationConfig;
  runId?: string;
  runStatus?: CanvasRunStatus;
  progress?: number;
  stage?: string;
};

export type CanvasEdge = {
  id: string;
  source: string;
  target: string;
  role: CanvasEdgeRole;
};

export type CanvasGroup = {
  id: string;
  name: string;
  nodeIds: string[];
  collapsed?: boolean;
};

export type CanvasViewport = { x: number; y: number; zoom: number };

export type CanvasBoard = {
  version: 2;
  viewport: CanvasViewport;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  groups?: CanvasGroup[];
};

export const EMPTY_CANVAS_BOARD: CanvasBoard = {
  version: 2,
  viewport: { x: 0, y: 0, zoom: 0.8 },
  nodes: [],
  edges: [],
  groups: [],
};

const TARGETS: Record<CanvasNodeKind, readonly CanvasNodeKind[]> = {
  text: ["image", "video_replicate", "video_animate"],
  upload: ["image", "video_replicate", "video_animate"],
  reference_batch: ["image"],
  dna: ["image", "video_replicate", "video_animate"],
  image: ["image", "video_replicate", "video_animate"],
  video_replicate: ["result_video"],
  video_animate: ["result_video"],
  result_image: ["image", "video_replicate", "video_animate"],
  result_batch: ["image"],
  result_video: ["video_replicate"],
  note: [],
};

const EDGE_ROLES = new Set<CanvasEdgeRole>([
  "prompt", "reference", "composition", "clothes", "scene", "face", "body", "identity",
  "source", "anchor", "frame", "batch", "other", "result",
]);

export function canConnectCanvasNodes(source: CanvasNodeKind, target: CanvasNodeKind) {
  return TARGETS[source].includes(target);
}

export function defaultCanvasEdgeRole(source: CanvasNodeKind, target: CanvasNodeKind): CanvasEdgeRole {
  if (target === "image") {
    if (source === "text") return "prompt";
    if (source === "dna") return "identity";
    if (source === "reference_batch" || source === "result_batch") return "batch";
    return "reference";
  }

  if (target === "video_replicate") {
    if (source === "text") return "prompt";
    if (source === "dna") return "identity";
    if (source === "image" || source === "result_image") return "anchor";
    return "source";
  }

  if (target === "video_animate") {
    if (source === "text") return "prompt";
    if (source === "dna") return "identity";
    if (source === "image" || source === "result_image") return "anchor";
    return "source";
  }

  return "result";
}

export function defaultCanvasEdgeRoleForNodes(
  source: Pick<CanvasNode, "kind" | "assetMediaKind">,
  target: Pick<CanvasNode, "kind">,
): CanvasEdgeRole {
  if (target.kind === "video_replicate" || target.kind === "video_animate") {
    if (source.kind === "text") return "prompt";
    if (source.kind === "dna") return "identity";
    if (source.kind === "image" || source.kind === "result_image") return "anchor";
    if ((source.kind === "upload" || source.kind === "result_video") && source.assetMediaKind === "image") return "anchor";
    if ((source.kind === "upload" || source.kind === "result_video") && source.assetMediaKind === "video") return "source";
  }
  return defaultCanvasEdgeRole(source.kind, target.kind);
}

export function canvasRolesForTarget(target: CanvasNodeKind): CanvasEdgeRole[] {
  if (target === "image") {
    return ["reference", "composition", "clothes", "scene", "face", "body", "other", "prompt", "identity", "batch", "frame"];
  }
  if (target === "video_replicate") return ["source", "anchor", "reference", "prompt", "identity"];
  if (target === "video_animate") return ["source", "anchor", "reference", "prompt", "identity"];
  return ["result"];
}

function normalizePromptMentions(value: unknown): CanvasPromptMention[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const mentions: CanvasPromptMention[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const sourceNodeId = typeof raw.sourceNodeId === "string" ? raw.sourceNodeId : "";
    const sourceKind = typeof raw.sourceKind === "string" && Object.prototype.hasOwnProperty.call(TARGETS, raw.sourceKind)
      ? raw.sourceKind as CanvasNodeKind
      : null;
    const role = typeof raw.role === "string" && EDGE_ROLES.has(raw.role as CanvasEdgeRole) ? raw.role as CanvasEdgeRole : null;
    const label = typeof raw.label === "string" ? raw.label.trim() : "";
    if (!sourceNodeId || !sourceKind || !role || !label) continue;
    mentions.push({
      sourceNodeId,
      sourceKind,
      role,
      label,
      assetId: typeof raw.assetId === "string" ? raw.assetId : undefined,
    });
  }
  return mentions.length ? mentions : undefined;
}

function normalizeNode(raw: Record<string, unknown>): CanvasNode | null {
  const id = typeof raw.id === "string" ? raw.id : "";
  const legacyKind = typeof raw.kind === "string" ? raw.kind : "";
  const kind = legacyKind === "video" ? "video_replicate" : legacyKind;
  if (!id || !Object.prototype.hasOwnProperty.call(TARGETS, kind)) return null;

  const generationId = typeof raw.generationId === "string" ? raw.generationId : undefined;
  const generationStatus = typeof raw.generationStatus === "string" ? raw.generationStatus as CanvasRunStatus : undefined;
  const imageGenerationConfig = kind === "image" || kind === "result_image"
    ? (parseImageGenerationConfig(raw.imageGenerationConfig) ?? { ...DEFAULT_IMAGE_GENERATION_CONFIG })
    : undefined;
  const videoGenerationConfig = kind === "video_replicate" || kind === "result_video"
    ? (parseMotionVideoGenerationConfig(raw.videoGenerationConfig) ?? { ...DEFAULT_MOTION_VIDEO_CONFIG })
    : undefined;
  const imageAnimationConfig = kind === "video_animate"
    ? (parseImageAnimationConfig(raw.imageAnimationConfig) ?? { ...DEFAULT_IMAGE_ANIMATION_CONFIG })
    : undefined;

  return {
    id,
    kind: kind as CanvasNodeKind,
    x: typeof raw.x === "number" && Number.isFinite(raw.x) ? raw.x : 0,
    y: typeof raw.y === "number" && Number.isFinite(raw.y) ? raw.y : 0,
    title: typeof raw.title === "string" ? raw.title : kind,
    text: typeof raw.text === "string" ? raw.text : "",
    promptMentions: normalizePromptMentions(raw.promptMentions),
    composition: raw.composition === "preserve" ? "preserve" : "free",
    clothes: raw.clothes === "preserve" || raw.clothes === "replace" ? raw.clothes : "free",
    scene: raw.scene === "preserve" || raw.scene === "replace" ? raw.scene : "free",
    identity: raw.identity === "free" ? "free" : "maju",
    assetId: typeof raw.assetId === "string" ? raw.assetId : undefined,
    assetUrl: typeof raw.assetUrl === "string" ? raw.assetUrl : undefined,
    assetMediaKind: raw.assetMediaKind === "video" ? "video" : raw.assetMediaKind === "image" ? "image" : undefined,
    videoPosterAssetId: typeof raw.videoPosterAssetId === "string" ? raw.videoPosterAssetId : undefined,
    videoPosterUrl: typeof raw.videoPosterUrl === "string" ? raw.videoPosterUrl : undefined,
    referenceItems: Array.isArray(raw.referenceItems) ? raw.referenceItems as CanvasReferenceItem[] : undefined,
    resultItems: Array.isArray(raw.resultItems) ? raw.resultItems as CanvasResultItem[] : undefined,
    videoEngine: raw.videoEngine === "seed" ? "seed" : "kling",
    videoDurationSeconds: typeof raw.videoDurationSeconds === "number" && Number.isFinite(raw.videoDurationSeconds) ? raw.videoDurationSeconds : 5,
    videoGenerationConfig,
    imageAnimationConfig,
    estimatedCredits: typeof raw.estimatedCredits === "number" ? raw.estimatedCredits : null,
    actualCredits: typeof raw.actualCredits === "number" ? raw.actualCredits : null,
    imageGenerationConfig,
    runId: typeof raw.runId === "string" ? raw.runId : generationId,
    runStatus: typeof raw.runStatus === "string" ? raw.runStatus as CanvasRunStatus : generationStatus,
    progress: typeof raw.progress === "number" ? raw.progress : undefined,
    stage: typeof raw.stage === "string" ? raw.stage : undefined,
  };
}

function normalizeEdgeRole(edge: CanvasEdge, nodeMap: Map<string, CanvasNode>): CanvasEdgeRole {
  const source = nodeMap.get(edge.source);
  const target = nodeMap.get(edge.target);
  if (!source || !target) return edge.role;

  if (target.kind === "video_replicate" || target.kind === "video_animate") {
    if (source.kind === "upload" && source.assetMediaKind === "image") return "anchor";
    if ((source.kind === "upload" || source.kind === "result_video") && source.assetMediaKind === "video") return "source";
    if (source.kind === "image" || source.kind === "result_image") return "anchor";
    if (source.kind === "text") return "prompt";
    if (source.kind === "dna") return "identity";
  }
  return edge.role;
}

function normalizeGroups(value: unknown, nodeIds: Set<string>): CanvasGroup[] {
  if (!Array.isArray(value)) return [];
  const groups: CanvasGroup[] = [];
  const assigned = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Grupo";
    if (!id || !Array.isArray(raw.nodeIds)) continue;
    const members = [...new Set(raw.nodeIds.filter((nodeId): nodeId is string => typeof nodeId === "string" && nodeIds.has(nodeId) && !assigned.has(nodeId)))];
    if (members.length < 2) continue;
    members.forEach((nodeId) => assigned.add(nodeId));
    groups.push(raw.collapsed === true ? { id, name, nodeIds: members, collapsed: true } : { id, name, nodeIds: members });
  }
  return groups;
}

export function parseCanvasBoard(value: unknown): CanvasBoard | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges) || !raw.viewport || typeof raw.viewport !== "object") return null;
  if (raw.version !== 1 && raw.version !== 2) return null;

  const nodes = raw.nodes
    .map((item) => item && typeof item === "object" ? normalizeNode(item as Record<string, unknown>) : null)
    .filter((node): node is CanvasNode => node !== null);
  if (raw.nodes.length > 0 && nodes.length === 0) return null;

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const nodeIds = new Set(nodeMap.keys());
  const edges = raw.edges
    .filter((item): item is CanvasEdge => {
      if (!item || typeof item !== "object") return false;
      const edge = item as Record<string, unknown>;
      return typeof edge.id === "string" && typeof edge.source === "string" && typeof edge.target === "string" && typeof edge.role === "string"
        && EDGE_ROLES.has(edge.role as CanvasEdgeRole) && nodeIds.has(edge.source) && nodeIds.has(edge.target);
    })
    .map((edge) => ({ ...edge, role: normalizeEdgeRole(edge, nodeMap) }));

  const viewport = raw.viewport as Record<string, unknown>;
  const rawZoom = typeof viewport.zoom === "number" && Number.isFinite(viewport.zoom) ? viewport.zoom : 0.8;
  return {
    version: 2,
    viewport: {
      x: typeof viewport.x === "number" && Number.isFinite(viewport.x) ? viewport.x : 0,
      y: typeof viewport.y === "number" && Number.isFinite(viewport.y) ? viewport.y : 0,
      zoom: Math.max(0.65, Math.min(1, rawZoom)),
    },
    nodes,
    edges,
    groups: normalizeGroups(raw.groups, nodeIds),
  };
}
