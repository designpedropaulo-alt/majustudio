import type { CanvasBoard, CanvasEdge, CanvasNode, CanvasNodeKind } from "../../shared/canvas";
import { defaultCanvasEdgeRoleForNodes } from "../../shared/canvas";
import { projectCanvasResults } from "../canvas/canvas-result-projection";

export type V42Kind = "image" | "video" | "upload" | "dna" | "prompt" | "multiref";

export type V42Result = {
  id: string;
  assetId?: string;
  assetUrl?: string;
  mediaKind?: "image" | "video";
  status?: string;
};

export type V42NodeSnapshot = {
  id: string;
  kind: V42Kind;
  x: number;
  y: number;
  title: string;
  prompt: string;
  refs: Array<{ id: string; assetId: string; assetUrl: string }>;
  results: V42Result[];
  activeResultIndex: number;
  progress?: number;
  stage?: string;
};

export type V42BoardSnapshot = {
  viewport: CanvasBoard["viewport"];
  nodes: V42NodeSnapshot[];
  edges: CanvasEdge[];
};

const TO_V42_KIND: Partial<Record<CanvasNodeKind, V42Kind>> = {
  image: "image",
  video_replicate: "video",
  video_animate: "video",
  upload: "upload",
  dna: "dna",
  text: "prompt",
  reference_batch: "multiref",
};

const TO_CANVAS_KIND: Record<V42Kind, CanvasNodeKind> = {
  image: "image",
  video: "video_replicate",
  upload: "upload",
  dna: "dna",
  prompt: "text",
  multiref: "reference_batch",
};

function resultForNode(node: CanvasNode): V42Result | null {
  if (!node.assetId && !node.assetUrl) return null;
  return {
    id: node.id,
    assetId: node.assetId,
    assetUrl: node.assetUrl,
    mediaKind: node.assetMediaKind,
    status: node.runStatus,
  };
}

export function canvasBoardToV42(board: CanvasBoard): V42BoardSnapshot {
  const projection = projectCanvasResults(board.nodes, board.edges);
  const resultsByGenerator = new Map<string, V42Result[]>();

  for (const edge of board.edges) {
    if (edge.role !== "result") continue;
    const resultNode = board.nodes.find((node) => node.id === edge.target);
    if (!resultNode) continue;
    const result = resultForNode(resultNode);
    if (!result) continue;
    const list = resultsByGenerator.get(edge.source) ?? [];
    list.push(result);
    resultsByGenerator.set(edge.source, list);
  }

  const nodes = board.nodes.flatMap<V42NodeSnapshot>((node) => {
    if (projection.hiddenNodeIds.has(node.id)) return [];
    const kind = TO_V42_KIND[node.kind];
    if (!kind) return [];
    const directResult = resultForNode(node);
    const projectedResults = resultsByGenerator.get(node.id) ?? [];
    const results = projectedResults.length ? projectedResults : directResult ? [directResult] : [];
    return [{
      id: node.id,
      kind,
      x: node.x,
      y: node.y,
      title: node.title,
      prompt: node.text,
      refs: (node.referenceItems ?? []).map((item) => ({ id: item.id, assetId: item.assetId, assetUrl: item.assetUrl })),
      results,
      activeResultIndex: Math.max(0, results.length - 1),
      progress: node.progress,
      stage: node.stage,
    }];
  });

  return {
    viewport: board.viewport,
    nodes,
    edges: projection.visualEdges,
  };
}

export function makeCanvasNodeFromV42(input: {
  id: string;
  kind: V42Kind;
  x: number;
  y: number;
  prompt?: string;
}): CanvasNode {
  const kind = TO_CANVAS_KIND[input.kind];
  return {
    id: input.id,
    kind,
    x: input.x,
    y: input.y,
    title: input.kind === "multiref" ? "Múltiplas refs" : input.kind === "prompt" ? "Texto / Prompt" : input.kind === "dna" ? "DNA Maju" : input.kind === "video" ? "Vídeo" : input.kind === "image" ? "Imagem" : "Upload",
    text: input.prompt ?? "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: input.kind === "dna" ? "maju" : "free",
  };
}

export function makeCanvasEdgeFromV42(input: {
  id: string;
  source: CanvasNode;
  target: CanvasNode;
}): CanvasEdge {
  return {
    id: input.id,
    source: input.source.id,
    target: input.target.id,
    role: defaultCanvasEdgeRoleForNodes(input.source, input.target),
  };
}
