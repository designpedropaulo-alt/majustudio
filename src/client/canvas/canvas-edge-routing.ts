import type { CanvasEdge, CanvasGroup, CanvasNode } from "../../shared/canvas";
import { canvasGroupBounds, type CanvasNodeSize } from "./canvas-groups";

export type EdgeAnchor = { x: number; y: number; collapsedGroupId?: string };

type Rect = { x: number; y: number; width: number; height: number; collapsedGroupId?: string };

function collapsedOwner(groups: CanvasGroup[], nodeId: string) {
  return groups.find((group) => group.collapsed === true && group.nodeIds.includes(nodeId));
}

function lane(edgeId: string) {
  let hash = 0;
  for (let i = 0; i < edgeId.length; i += 1) hash = (hash * 31 + edgeId.charCodeAt(i)) | 0;
  return ((Math.abs(hash) % 5) - 2) * 7;
}

function nodeRect(node: CanvasNode, size: CanvasNodeSize): Rect {
  return { x: node.x, y: node.y, width: size.width, height: size.height };
}

function groupRect(group: CanvasGroup, nodes: CanvasNode[], sizes: Record<string, CanvasNodeSize>): Rect | null {
  const bounds = canvasGroupBounds(group, { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes, edges: [], groups: [group] }, sizes);
  if (!bounds) return null;
  return { x: bounds.x, y: bounds.y, width: bounds.width, height: 42, collapsedGroupId: group.id };
}

function horizontalFace(rect: Rect, side: "left" | "right", offset: number): EdgeAnchor {
  return {
    x: side === "right" ? rect.x + rect.width : rect.x,
    y: rect.y + rect.height / 2 + offset,
    collapsedGroupId: rect.collapsedGroupId,
  };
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

  const sourceRect = sourceGroup ? groupRect(sourceGroup, nodes, sizes) ?? nodeRect(source, sourceSize) : nodeRect(source, sourceSize);
  const targetRect = targetGroup ? groupRect(targetGroup, nodes, sizes) ?? nodeRect(target, targetSize) : nodeRect(target, targetSize);
  const sourceCenterX = sourceRect.x + sourceRect.width / 2;
  const targetCenterX = targetRect.x + targetRect.width / 2;
  const targetIsRight = targetCenterX >= sourceCenterX;

  const sourceAnchor = horizontalFace(sourceRect, targetIsRight ? "right" : "left", offset);
  const targetAnchor = horizontalFace(targetRect, targetIsRight ? "left" : "right", offset);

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
