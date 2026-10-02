import type { CanvasBoard, CanvasGroup } from "../../shared/canvas";

export type CanvasNodeSize = { width: number; height: number };

const DEFAULT_W = 190;
const DEFAULT_H = 140;

function sizeFor(id: string, sizes: Record<string, CanvasNodeSize>) {
  return sizes[id] ?? { width: DEFAULT_W, height: DEFAULT_H };
}

export function createCanvasGroup(
  board: CanvasBoard,
  nodeIds: Iterable<string>,
  id: string,
  name = "Grupo",
): CanvasBoard {
  const valid = new Set(board.nodes.map((node) => node.id));
  const uniqueIds = [...new Set(nodeIds)].filter((nodeId) => valid.has(nodeId));
  if (uniqueIds.length < 2) return board;

  const grouped = new Set(uniqueIds);
  const groups = (board.groups ?? [])
    .map((group) => ({ ...group, nodeIds: group.nodeIds.filter((nodeId) => !grouped.has(nodeId)) }))
    .filter((group) => group.nodeIds.length >= 2);

  return {
    ...board,
    groups: [...groups, { id, name: name.trim() || "Grupo", nodeIds: uniqueIds }],
  };
}

export function renameCanvasGroup(board: CanvasBoard, groupId: string, name: string): CanvasBoard {
  const nextName = name.trim();
  if (!nextName) return board;
  const groups = board.groups ?? [];
  if (!groups.some((group) => group.id === groupId)) return board;
  return {
    ...board,
    groups: groups.map((group) => group.id === groupId ? { ...group, name: nextName } : group),
  };
}

export function setCanvasGroupCollapsed(board: CanvasBoard, groupId: string, collapsed: boolean): CanvasBoard {
  const groups = board.groups ?? [];
  if (!groups.some((group) => group.id === groupId)) return board;
  return {
    ...board,
    groups: groups.map((group) => {
      if (group.id !== groupId) return group;
      if (collapsed) return { ...group, collapsed: true };
      const { collapsed: _collapsed, ...expanded } = group;
      return expanded;
    }),
  };
}

export function addNodesToCanvasGroup(board: CanvasBoard, groupId: string, nodeIds: Iterable<string>): CanvasBoard {
  const target = (board.groups ?? []).find((group) => group.id === groupId);
  if (!target) return board;
  const valid = new Set(board.nodes.map((node) => node.id));
  const incoming = [...new Set(nodeIds)].filter((nodeId) => valid.has(nodeId));
  if (!incoming.length) return board;
  const claimed = new Set(incoming);
  const groups = (board.groups ?? [])
    .map((group) => group.id === groupId
      ? { ...group, nodeIds: [...new Set([...group.nodeIds, ...incoming])] }
      : { ...group, nodeIds: group.nodeIds.filter((nodeId) => !claimed.has(nodeId)) })
    .filter((group) => group.nodeIds.length >= 2);
  return { ...board, groups };
}

export function removeNodesFromCanvasGroup(board: CanvasBoard, groupId: string, nodeIds: Iterable<string>): CanvasBoard {
  const removed = new Set(nodeIds);
  if (!removed.size) return board;
  const groups = (board.groups ?? [])
    .map((group) => group.id === groupId ? { ...group, nodeIds: group.nodeIds.filter((nodeId) => !removed.has(nodeId)) } : group)
    .filter((group) => group.nodeIds.length >= 2);
  return { ...board, groups };
}

export function ungroupCanvasGroup(board: CanvasBoard, groupId: string): CanvasBoard {
  const groups = board.groups ?? [];
  if (!groups.some((group) => group.id === groupId)) return board;
  return { ...board, groups: groups.filter((group) => group.id !== groupId) };
}

export function deleteNodesFromCanvasGroups(board: CanvasBoard, deletedIds: Iterable<string>): CanvasBoard {
  const deleted = new Set(deletedIds);
  if (!deleted.size || !(board.groups ?? []).length) return board;
  return {
    ...board,
    groups: (board.groups ?? [])
      .map((group) => ({ ...group, nodeIds: group.nodeIds.filter((nodeId) => !deleted.has(nodeId)) }))
      .filter((group) => group.nodeIds.length >= 2),
  };
}

export function canvasGroupBounds(
  group: CanvasGroup,
  board: CanvasBoard,
  sizes: Record<string, CanvasNodeSize>,
  padding = 28,
) {
  const memberSet = new Set(group.nodeIds);
  const members = board.nodes.filter((node) => memberSet.has(node.id));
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
  const group = (board.groups ?? []).find((item) => item.id === groupId);
  if (!group || (!dx && !dy)) return board;
  const members = new Set(group.nodeIds);
  return {
    ...board,
    nodes: board.nodes.map((node) => members.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node),
  };
}
