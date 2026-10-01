import type { CanvasBoard, CanvasEdge, CanvasGroup, CanvasNode } from "../shared/canvas";

const resultKind = (node: CanvasNode | undefined) => node?.kind === "result_image" || node?.kind === "result_video";
const generatorKind = (node: CanvasNode | undefined) => node?.kind === "image" || node?.kind === "video_animate" || node?.kind === "video_replicate";

function mergeResultIntoSource(source: CanvasNode, result: CanvasNode): CanvasNode {
  return {
    ...source,
    assetId: result.assetId,
    assetUrl: result.assetUrl,
    assetMediaKind: result.assetMediaKind,
    videoPosterAssetId: result.videoPosterAssetId ?? source.videoPosterAssetId,
    videoPosterUrl: result.videoPosterUrl ?? source.videoPosterUrl,
    videoDurationSeconds: result.videoDurationSeconds ?? source.videoDurationSeconds,
    videoEngine: result.videoEngine ?? source.videoEngine,
    imageGenerationConfig: result.imageGenerationConfig ?? source.imageGenerationConfig,
    imageAnimationConfig: result.imageAnimationConfig ?? source.imageAnimationConfig,
    videoGenerationConfig: result.videoGenerationConfig ?? source.videoGenerationConfig,
    estimatedCredits: result.estimatedCredits ?? source.estimatedCredits,
    actualCredits: result.actualCredits ?? source.actualCredits,
    runId: result.runId ?? source.runId,
    runStatus: result.runStatus ?? source.runStatus,
    progress: result.progress ?? source.progress,
    stage: result.stage ?? source.stage,
  };
}

function remapGroup(group: CanvasGroup, remap: Map<string, string>, removed: Set<string>): CanvasGroup | null {
  const nodeIds = [...new Set(group.nodeIds.map((id) => remap.get(id) ?? id).filter((id) => !removed.has(id)))];
  if (nodeIds.length < 2) return null;
  return { ...group, nodeIds };
}

/**
 * Migrates legacy server-created result nodes into their originating generator
 * node. Outgoing semantic edges are rewired so existing workflows keep working.
 */
export function coalesceLegacyCanvasResults(board: CanvasBoard): CanvasBoard {
  const byId = new Map(board.nodes.map((node) => [node.id, node]));
  const removed = new Set<string>();
  const remap = new Map<string, string>();
  const consumedResultEdges = new Set<string>();
  let changed = false;

  for (const edge of board.edges) {
    if (edge.role !== "result") continue;
    const source = byId.get(edge.source);
    const result = byId.get(edge.target);
    if (!generatorKind(source) || !resultKind(result) || !source || !result) continue;
    byId.set(source.id, mergeResultIntoSource(source, result));
    removed.add(result.id);
    remap.set(result.id, source.id);
    consumedResultEdges.add(edge.id);
    changed = true;
  }

  if (!changed) return board;

  const nodes = board.nodes.filter((node) => !removed.has(node.id)).map((node) => byId.get(node.id) ?? node);
  const validIds = new Set(nodes.map((node) => node.id));
  const seen = new Set<string>();
  const edges: CanvasEdge[] = [];
  for (const edge of board.edges) {
    if (consumedResultEdges.has(edge.id)) continue;
    const source = remap.get(edge.source) ?? edge.source;
    const target = remap.get(edge.target) ?? edge.target;
    if (source === target || !validIds.has(source) || !validIds.has(target)) continue;
    const key = `${source}|${target}|${edge.role}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ ...edge, source, target });
  }

  const groups = (board.groups ?? []).map((group) => remapGroup(group, remap, removed)).filter((group): group is CanvasGroup => !!group);
  return { ...board, nodes, edges, groups };
}
