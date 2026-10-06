import type { CanvasBoard, CanvasEdge, CanvasNode, CanvasNodeKind } from "../../shared/canvas";
import { canConnectCanvasNodes, defaultCanvasEdgeRoleForNodes } from "../../shared/canvas";
import { projectCanvasResults } from "../canvas/canvas-result-projection";

export type V42Kind = "image" | "video" | "upload" | "dna" | "prompt" | "multiref";

export type V42Result = {
  id: string;
  assetId?: string;
  assetUrl?: string;
  mediaKind?: "image" | "video";
  status?: string;
};

export type V42Ref = { id: string; assetId?: string; assetUrl?: string };

export type V42NodeSnapshot = {
  id: string;
  kind: V42Kind;
  x: number;
  y: number;
  title: string;
  prompt: string;
  refs: V42Ref[];
  results: V42Result[];
  activeResultIndex: number;
  progress?: number;
  stage?: string;
};

export type V42BoardSnapshot = {
  viewport: CanvasBoard["viewport"];
  nodes: V42NodeSnapshot[];
  edges: Array<{ id: string; source: string; target: string }>;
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
    edges: projection.visualEdges.map(({ id, source, target }) => ({ id, source, target })),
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

/**
 * Applies the v42-editable surface to a real CanvasBoard without deleting data
 * the v42 preview does not own yet (result nodes/edges, notes, result batches,
 * provider configs, asset metadata, etc.). Existing supported nodes are patched
 * instead of reconstructed so generation/provider fields survive untouched.
 */
export function mergeV42IntoCanvasBoard(snapshot: V42BoardSnapshot, base: CanvasBoard): CanvasBoard {
  const baseNodeMap = new Map(base.nodes.map((node) => [node.id, node]));
  const editableIds = new Set(snapshot.nodes.map((node) => node.id));

  const editedNodes = snapshot.nodes.map((item) => {
    const existing = baseNodeMap.get(item.id);
    const template = existing ?? makeCanvasNodeFromV42(item);
    const activeMedia = item.kind === "upload" || item.kind === "dna"
      ? item.results[Math.min(Math.max(0, item.activeResultIndex), Math.max(0, item.results.length - 1))]
      : undefined;
    return {
      ...template,
      x: item.x,
      y: item.y,
      text: item.prompt,
      title: item.title || template.title,
      ...((item.kind === "upload" || item.kind === "dna") && activeMedia ? {
        assetId: activeMedia.assetId,
        assetUrl: activeMedia.assetUrl,
        assetMediaKind: activeMedia.mediaKind,
      } : {}),
      referenceItems: item.kind === "multiref"
        ? item.refs
            .filter((ref) => ref.assetId && ref.assetUrl)
            .map((ref) => ({
              id: ref.id,
              name: "Referência",
              assetId: ref.assetId!,
              assetUrl: ref.assetUrl!,
              role: "reference" as const,
              instruction: "",
            }))
        : template.referenceItems,
    };
  });

  const preservedNodes = base.nodes.filter((node) => {
    if (editableIds.has(node.id)) return false;
    if (node.kind === "result_image" || node.kind === "result_video" || node.kind === "result_batch" || node.kind === "note") return true;
    return TO_V42_KIND[node.kind] === undefined;
  });

  const nextNodes = [...editedNodes, ...preservedNodes];
  const nextNodeMap = new Map(nextNodes.map((node) => [node.id, node]));

  const preservedEdges = base.edges.filter((edge) => {
    if (edge.role === "result") return nextNodeMap.has(edge.source) && nextNodeMap.has(edge.target);
    const source = baseNodeMap.get(edge.source);
    const target = baseNodeMap.get(edge.target);
    const touchesUnsupported = !source || !target || TO_V42_KIND[source.kind] === undefined || TO_V42_KIND[target.kind] === undefined;
    return touchesUnsupported && nextNodeMap.has(edge.source) && nextNodeMap.has(edge.target);
  });

  const visualEdges: CanvasEdge[] = snapshot.edges.flatMap((edge) => {
    const source = nextNodeMap.get(edge.source);
    const target = nextNodeMap.get(edge.target);
    if (!source || !target || source.id === target.id) return [];
    if (!canConnectCanvasNodes(source.kind, target.kind)) return [];
    if (target.kind === "video_animate" && source.kind === "upload" && source.assetMediaKind === "video") return [];
    return [makeCanvasEdgeFromV42({ id: edge.id, source, target })];
  });

  const dedup = new Map<string, CanvasEdge>();
  [...preservedEdges, ...visualEdges].forEach((edge) => dedup.set(edge.id, edge));

  return {
    ...base,
    version: 2,
    viewport: snapshot.viewport,
    nodes: nextNodes,
    edges: [...dedup.values()],
  };
}
