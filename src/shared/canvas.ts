export type CanvasNodeKind = "text" | "image" | "video" | "upload" | "dna" | "result_image" | "result_video" | "note";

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
  | "result";

export type CanvasImageMode = "free" | "preserve" | "replace";
export type CanvasIdentityMode = "maju" | "free";
export type CanvasGenerationStatus = "pending" | "claimed" | "running" | "completed" | "failed";

export type CanvasNode = {
  id: string;
  kind: CanvasNodeKind;
  x: number;
  y: number;
  title: string;
  text: string;
  composition: Exclude<CanvasImageMode, "replace">;
  clothes: CanvasImageMode;
  scene: CanvasImageMode;
  identity: CanvasIdentityMode;
  assetId?: string;
  assetUrl?: string;
  generationId?: string;
  generationStatus?: CanvasGenerationStatus;
  progress?: number;
  stage?: string;
};

export type CanvasEdge = {
  id: string;
  source: string;
  target: string;
  role: CanvasEdgeRole;
};

export type CanvasViewport = { x: number; y: number; zoom: number };

export type CanvasBoard = {
  version: 1;
  viewport: CanvasViewport;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
};

export const EMPTY_CANVAS_BOARD: CanvasBoard = {
  version: 1,
  viewport: { x: 0, y: 0, zoom: 0.8 },
  nodes: [],
  edges: [],
};

const TARGETS: Record<CanvasNodeKind, readonly CanvasNodeKind[]> = {
  text: ["image", "video"],
  upload: ["image", "video"],
  dna: ["image", "video"],
  image: ["image", "video", "result_image"],
  result_image: ["image", "video"],
  video: ["image", "result_video"],
  result_video: ["video"],
  note: [],
};

export function canConnectCanvasNodes(source: CanvasNodeKind, target: CanvasNodeKind) {
  return TARGETS[source].includes(target);
}

export function defaultCanvasEdgeRole(source: CanvasNodeKind, target: CanvasNodeKind): CanvasEdgeRole {
  if (target === "image") {
    if (source === "text") return "prompt";
    if (source === "dna") return "identity";
    if (source === "video") return "frame";
    return "reference";
  }
  if (target === "video") {
    if (source === "text") return "prompt";
    if (source === "dna") return "identity";
    if (source === "image" || source === "result_image") return "anchor";
    return "source";
  }
  return "result";
}

export function canvasRolesForTarget(target: CanvasNodeKind): CanvasEdgeRole[] {
  if (target === "image") return ["reference", "composition", "clothes", "scene", "face", "body", "prompt", "identity", "frame"];
  if (target === "video") return ["source", "anchor", "reference", "prompt", "identity"];
  return ["result"];
}
