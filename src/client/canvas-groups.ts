import type { CanvasBoard, CanvasNode } from "../shared/canvas";

export type CanvasNodeSize = { width: number; height: number };
export type CanvasGroupDescriptor = { id: string; name: string; nodeIds: string[] };

const DEFAULT_W = 190;
const DEFAULT_H = 140;

function sizeFor(id: string, sizes: Record<string, CanvasNodeSize>) {
  return sizes[id] ?? { width: DEFAULT_W, height: DEFAULT_H };
}

function clearGroup(node: CanvasNode): CanvasNode {
  const next = { ...node };
  delete next.groupId;
  delete next.groupName;
  return next;
}

export function canvasGroups(board: CanvasBoard): CanvasGroupDescriptor[] {
  const grouped = new Map<string, CanvasGroupDescriptor>();
  for (const node of board.nodes) {
    if (!node.groupId) continue;
    const existing = grouped.get(node.groupId) ?? {
      id: node.groupId,
      name: node.groupName?.trim() || "Grupo",
      nodeIds: [],
    };
    existing.nodeIds.push(node.id);
    if (node.groupName?.trim()) existing.name = node.groupName.trim();
    grouped.set(node.groupId, existing);
  }
  return [...grouped.values()].filter((group) => group.nodeIds.length >= 2);
}

export function createCanvasGroup(
  board: CanvasBoard,
  nodeIds: Iterable<string>,
  id: string,
  name = "Grupo",
): CanvasBoard {
  const chosen = new Set(nodeIds);
  const validCount = board.nodes.filter((node) => chosen.has(node.id)).length;
  if (validCount < 2) return board;
  const nextName = name.trim() || "Grupo";
  return {
    ...board,
    nodes: board.nodes.map((node) => chosen.has(node.id)
      ? { ...node, groupId: id, groupName: nextName }
      : node),
  };
}

export function renameCanvasGroup(board: CanvasBoard, groupId: string, name: string): CanvasBoard {
  const nextName = name.trim();
  if (!nextName || !board.nodes.some((node) => node.groupId === groupId)) return board;
  return {
    ...board,
    nodes: board.nodes.map((node) => node.groupId === groupId ? { ...node, groupName: nextName } : node),
  };
}

export function ungroupCanvasGroup(board: CanvasBoard, groupId: string): CanvasBoard {
  if (!board.nodes.some((node) => node.groupId === groupId)) return board;
  return {
    ...board,
    nodes: board.nodes.map((node) => node.groupId === groupId ? clearGroup(node) : node),
  };
}

export function normalizeCanvasGroups(board: CanvasBoard): CanvasBoard {
  const counts = new Map<string, number>();
  for (const node of board.nodes) if (node.groupId) counts.set(node.groupId, (counts.get(node.groupId) ?? 0) + 1);
  let changed = false;
  const nodes = board.nodes.map((node) => {
    if (!node.groupId || (counts.get(node.groupId) ?? 0) >= 2) return node;
    changed = true;
    return clearGroup(node);
  });
  return changed ? { ...board, nodes } : board;
}

export function canvasGroupBounds(
  groupId: string,
  board: CanvasBoard,
  sizes: Record<string, CanvasNodeSize>,
  padding = 28,
) {
  const members = board.nodes.filter((node) => node.groupId === groupId);
  if (members.length < 2) return null;
  const left = Math.min(...members.map((node) => node.x));
  const top = Math.min(...members.map((node) => node.y));
  const right = Math.max(...members.map((node) => node.x + sizeFor(node.id, sizes).width));
  const bottom = Math.max(...members.map((node) => node.y + sizeFor(node.id, sizes).height));
  return {
    x: left - padding,
    y: top - padding - 28,
    width: right - left + padding * 2,
    height: bottom - top + padding * 2 + 28,
  };
}

export function moveCanvasGroup(board: CanvasBoard, groupId: string, dx: number, dy: number): CanvasBoard {
  if ((!dx && !dy) || !board.nodes.some((node) => node.groupId === groupId)) return board;
  return {
    ...board,
    nodes: board.nodes.map((node) => node.groupId === groupId ? { ...node, x: node.x + dx, y: node.y + dy } : node),
  };
}
