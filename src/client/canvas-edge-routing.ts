import type { CanvasEdge, CanvasGroup, CanvasNode } from "../shared/canvas";
import { canvasGroupBounds, type CanvasNodeSize } from "./canvas-groups";

export type EdgeAnchor = { x: number; y: number; collapsedGroupId?: string };

function collapsedOwner(groups: CanvasGroup[], nodeId: string) {
  return groups.find((group) => group.collapsed === true && group.nodeIds.includes(nodeId));
}

function lane(edgeId: string) {
  let hash = 0;
  for (let i = 0; i < edgeId.length; i += 1) hash = (hash * 31 + edgeId.charCodeAt(i)) | 0;
  return ((Math.abs(hash) % 5) - 2) * 7;
}

export function canvasEdgeAnchors(input: {
  edge: CanvasEdge;
  nodes: CanvasNode[];
  groups: CanvasGroup[];
  sizes: Record<string, CanvasNodeSize>;
  defaultWidth?: number;
  defaultHeight?: number;
}): { source: EdgeAnchor; target: EdgeAnchor; internalCollapsed: boolean } | null {
  const { edge, nodes, groups, sizes } = input;
  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  if (!source || !target) return null;

  const sourceGroup = collapsedOwner(groups, source.id);
  const targetGroup = collapsedOwner(groups, target.id);
  if (sourceGroup && targetGroup && sourceGroup.id === targetGroup.id) {
    return {
      source: { x: 0, y: 0, collapsedGroupId: sourceGroup.id },
      target: { x: 0, y: 0, collapsedGroupId: targetGroup.id },
      internalCollapsed: true,
    };
  }

  const defaultWidth = input.defaultWidth ?? 190;
  const defaultHeight = input.defaultHeight ?? 120;
  const offset = lane(edge.id);
  const sourceSize = sizes[source.id] ?? { width: defaultWidth, height: defaultHeight };
  const targetSize = sizes[target.id] ?? { width: defaultWidth, height: defaultHeight };

  let sourceAnchor: EdgeAnchor = { x: source.x + sourceSize.width, y: source.y + sourceSize.height / 2 + offset };
  let targetAnchor: EdgeAnchor = { x: target.x, y: target.y + targetSize.height / 2 + offset };

  if (sourceGroup) {
    const bounds = canvasGroupBounds(sourceGroup, { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes, edges: [], groups }, sizes);
    if (bounds) sourceAnchor = { x: bounds.x + bounds.width, y: bounds.y + 21 + offset, collapsedGroupId: sourceGroup.id };
  }
  if (targetGroup) {
    const bounds = canvasGroupBounds(targetGroup, { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes, edges: [], groups }, sizes);
    if (bounds) targetAnchor = { x: bounds.x, y: bounds.y + 21 + offset, collapsedGroupId: targetGroup.id };
  }

  return { source: sourceAnchor, target: targetAnchor, internalCollapsed: false };
}

export function collapsedGroupExternalEdgeCount(group: CanvasGroup, edges: CanvasEdge[]) {
  const members = new Set(group.nodeIds);
  let incoming = 0;
  let outgoing = 0;
  for (const edge of edges) {
    const sourceInside = members.has(edge.source);
    const targetInside = members.has(edge.target);
    if (!sourceInside && targetInside) incoming += 1;
    if (sourceInside && !targetInside) outgoing += 1;
  }
  return { incoming, outgoing };
}
