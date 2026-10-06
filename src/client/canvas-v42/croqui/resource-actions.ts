import type { V42BoardSnapshot, V42NodeSnapshot, V42Result } from "../canvas-v42-adapter";
import type { CroquiAsset } from "./dom-adapter";

function resourceResult(asset: CroquiAsset): V42Result {
  if (!asset.assetId || !asset.url || !asset.mediaKind) throw new Error("v42_resource_media_required");
  return {
    id: `resource_${asset.id}`,
    assetId: asset.assetId,
    assetUrl: asset.url,
    mediaKind: asset.mediaKind,
    status: "ready",
  };
}

function resourceNode(asset: CroquiAsset, x: number, y: number): V42NodeSnapshot {
  if (asset.type === "dna") {
    return {
      id: `dna_${crypto.randomUUID()}`,
      kind: "dna",
      x,
      y,
      title: "DNA Maju",
      prompt: "",
      refs: [],
      results: [resourceResult(asset)],
      activeResultIndex: 0,
    };
  }
  return {
    id: `resource_${crypto.randomUUID()}`,
    kind: "upload",
    x,
    y,
    title: asset.name,
    prompt: "",
    refs: [],
    results: [resourceResult(asset)],
    activeResultIndex: 0,
  };
}

function existingResourceNode(snapshot: V42BoardSnapshot, asset: CroquiAsset) {
  if (asset.type === "dna") return snapshot.nodes.find((node) => node.kind === "dna") ?? null;
  return snapshot.nodes.find((node) => node.results.some((result) => result.assetId === asset.assetId)) ?? null;
}

export function addResourceToSnapshot(
  snapshot: V42BoardSnapshot,
  asset: CroquiAsset,
  position?: { x: number; y: number },
): { snapshot: V42BoardSnapshot; nodeId: string } {
  const existing = existingResourceNode(snapshot, asset);
  if (existing) return { snapshot, nodeId: existing.id };
  const offset = snapshot.nodes.length % 6;
  const node = resourceNode(asset, position?.x ?? 120 + offset * 26, position?.y ?? 100 + offset * 24);
  return { snapshot: { ...snapshot, nodes: [...snapshot.nodes, node] }, nodeId: node.id };
}

export function attachResourceToPrompt(
  snapshot: V42BoardSnapshot,
  asset: CroquiAsset,
  requestedTargetId?: string | null,
): { snapshot: V42BoardSnapshot; sourceId: string; targetId: string } {
  const added = addResourceToSnapshot(snapshot, asset);
  let next = added.snapshot;
  let target = requestedTargetId
    ? next.nodes.find((node) => node.id === requestedTargetId && (node.kind === "image" || node.kind === "video")) ?? null
    : null;

  if (!target) {
    const source = next.nodes.find((node) => node.id === added.nodeId)!;
    target = {
      id: `image_${crypto.randomUUID()}`,
      kind: "image",
      x: source.x + 330,
      y: source.y,
      title: "Imagem",
      prompt: "",
      refs: [],
      results: [],
      activeResultIndex: 0,
    };
    next = { ...next, nodes: [...next.nodes, target] };
  }

  const alreadyLinked = next.edges.some((edge) => edge.source === added.nodeId && edge.target === target!.id);
  if (!alreadyLinked) {
    next = {
      ...next,
      edges: [...next.edges, { id: `edge_${crypto.randomUUID()}`, source: added.nodeId, target: target.id }],
    };
  }
  return { snapshot: next, sourceId: added.nodeId, targetId: target.id };
}
