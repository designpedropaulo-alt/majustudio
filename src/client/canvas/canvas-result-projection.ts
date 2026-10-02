import type { CanvasEdge, CanvasNode, CanvasResultItem } from "../../shared/canvas";

const GENERATOR_KINDS = new Set(["image", "video_animate", "video_replicate"]);
const RESULT_KINDS = new Set(["result_image", "result_video"]);

export type CanvasResultProjection = {
  hiddenNodeIds: Set<string>;
  hiddenEdgeIds: Set<string>;
  resultByGeneratorId: Map<string, CanvasNode>;
  resultsByGeneratorId: Map<string, CanvasNode[]>;
  generatorByResultId: Map<string, string>;
  visualEdges: CanvasEdge[];
};

/**
 * Builds a presentation-only view of generated results.
 *
 * The persisted Canvas remains generator -> result through a `result` edge.
 * This projection only hides paired result nodes/edges in the UI, exposes the
 * newest result on its generator card and visually re-anchors downstream edges
 * to the generator. When one generator owns multiple results, the projected
 * newest result receives a `resultItems` list for the inline variations UI.
 * The persisted arrays and their objects are never mutated.
 */
export function projectCanvasResults(nodes: CanvasNode[], edges: CanvasEdge[]): CanvasResultProjection {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const nodeOrder = new Map(nodes.map((node, index) => [node.id, index]));
  const hiddenNodeIds = new Set<string>();
  const hiddenEdgeIds = new Set<string>();
  const rawResultsByGeneratorId = new Map<string, CanvasNode[]>();
  const resultByGeneratorId = new Map<string, CanvasNode>();
  const resultsByGeneratorId = new Map<string, CanvasNode[]>();
  const generatorByResultId = new Map<string, string>();

  for (const edge of edges) {
    if (edge.role !== "result") continue;
    const generator = nodeMap.get(edge.source);
    const result = nodeMap.get(edge.target);
    if (!generator || !result || !GENERATOR_KINDS.has(generator.kind) || !RESULT_KINDS.has(result.kind)) continue;

    hiddenNodeIds.add(result.id);
    hiddenEdgeIds.add(edge.id);
    generatorByResultId.set(result.id, generator.id);

    const bucket = rawResultsByGeneratorId.get(generator.id) ?? [];
    bucket.push(result);
    rawResultsByGeneratorId.set(generator.id, bucket);
  }

  for (const [generatorId, rawResults] of rawResultsByGeneratorId) {
    const ordered = [...rawResults].sort((a, b) => (nodeOrder.get(a.id) ?? -1) - (nodeOrder.get(b.id) ?? -1));
    resultsByGeneratorId.set(generatorId, ordered);
    const latest = ordered.at(-1);
    if (!latest) continue;

    const variationItems = ordered.flatMap<CanvasResultItem>((item) => {
      if (!item.assetId || !item.assetUrl) return [];
      return [{
        id: item.id,
        assetId: item.assetId,
        assetUrl: item.assetUrl,
        name: item.title,
        status: item.runStatus,
      }];
    });

    resultByGeneratorId.set(generatorId, variationItems.length > 1
      ? { ...latest, resultItems: variationItems }
      : latest);
  }

  const visualEdges = edges.flatMap((edge) => {
    if (hiddenEdgeIds.has(edge.id)) return [];
    const source = generatorByResultId.get(edge.source) ?? edge.source;
    const target = generatorByResultId.get(edge.target) ?? edge.target;
    if (source === edge.source && target === edge.target) return [edge];
    return [{ ...edge, source, target }];
  });

  return { hiddenNodeIds, hiddenEdgeIds, resultByGeneratorId, resultsByGeneratorId, generatorByResultId, visualEdges };
}
