import type { CanvasBoard, CanvasEdge, CanvasGroup, CanvasNode } from "../shared/canvas";

export type CanvasSelectionPayload = {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  groups?: CanvasGroup[];
};

const RUNTIME_FIELDS: Array<keyof CanvasNode> = [
  "runId",
  "runStatus",
  "progress",
  "stage",
  "actualCredits",
];

function cloneForEditing(source: CanvasNode): CanvasNode {
  const clone = structuredClone(source);
  for (const field of RUNTIME_FIELDS) delete clone[field];
  return clone;
}

export function duplicateCanvasNode(source: CanvasNode, id: string, offset = 28): CanvasNode {
  const duplicate = cloneForEditing(source);
  duplicate.id = id;
  duplicate.x += offset;
  duplicate.y += offset;
  return duplicate;
}

export function copyCanvasSelection(board: CanvasBoard, selectedNodeIds: Iterable<string>): CanvasSelectionPayload {
  const ids = new Set(selectedNodeIds);
  return {
    nodes: board.nodes.filter((node) => ids.has(node.id)).map((node) => structuredClone(node)),
    edges: board.edges
      .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
      .map((edge) => structuredClone(edge)),
    groups: (board.groups ?? [])
      .filter((group) => group.nodeIds.length >= 2 && group.nodeIds.every((nodeId) => ids.has(nodeId)))
      .map((group) => structuredClone(group)),
  };
}

export function pasteCanvasSelection(
  board: CanvasBoard,
  payload: CanvasSelectionPayload,
  createId: () => string,
  offset = 32,
): { board: CanvasBoard; pastedNodeIds: string[] } {
  if (!payload.nodes.length) return { board, pastedNodeIds: [] };

  const idMap = new Map<string, string>();
  for (const node of payload.nodes) idMap.set(node.id, createId());

  const pastedNodes = payload.nodes.map((source) => {
    const node = cloneForEditing(source);
    node.id = idMap.get(source.id)!;
    node.x += offset;
    node.y += offset;
    return node;
  });

  const pastedEdges = payload.edges.flatMap((edge) => {
    const source = idMap.get(edge.source);
    const target = idMap.get(edge.target);
    if (!source || !target) return [];
    return [{ ...structuredClone(edge), id: createId(), source, target }];
  });

  const pastedGroups = (payload.groups ?? []).flatMap((group) => {
    const nodeIds = group.nodeIds.map((nodeId) => idMap.get(nodeId)).filter((nodeId): nodeId is string => !!nodeId);
    if (nodeIds.length < 2) return [];
    return [{ ...structuredClone(group), id: createId(), nodeIds }];
  });

  return {
    board: {
      ...board,
      nodes: [...board.nodes, ...pastedNodes],
      edges: [...board.edges, ...pastedEdges],
      groups: [...(board.groups ?? []), ...pastedGroups],
    },
    pastedNodeIds: pastedNodes.map((node) => node.id),
  };
}

export function deleteCanvasSelection(board: CanvasBoard, selectedNodeIds: Iterable<string>): CanvasBoard {
  const ids = new Set(selectedNodeIds);
  if (!ids.size) return board;
  return {
    ...board,
    nodes: board.nodes.filter((node) => !ids.has(node.id)),
    edges: board.edges.filter((edge) => !ids.has(edge.source) && !ids.has(edge.target)),
    groups: (board.groups ?? [])
      .map((group) => ({ ...group, nodeIds: group.nodeIds.filter((nodeId) => !ids.has(nodeId)) }))
      .filter((group) => group.nodeIds.length >= 2),
  };
}

export type CanvasHistory = {
  past: CanvasSelectionPayload[];
  present: CanvasSelectionPayload;
  future: CanvasSelectionPayload[];
};

function graphSnapshot(board: CanvasBoard): CanvasSelectionPayload {
  return {
    nodes: structuredClone(board.nodes),
    edges: structuredClone(board.edges),
    groups: structuredClone(board.groups ?? []),
  };
}

export function createCanvasHistory(board: CanvasBoard): CanvasHistory {
  return { past: [], present: graphSnapshot(board), future: [] };
}

export function pushCanvasHistory(history: CanvasHistory, board: CanvasBoard, limit = 60): CanvasHistory {
  return {
    past: [...history.past, history.present].slice(-limit),
    present: graphSnapshot(board),
    future: [],
  };
}

export function undoCanvasHistory(history: CanvasHistory): CanvasHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: structuredClone(previous),
    future: [history.present, ...history.future],
  };
}

export function redoCanvasHistory(history: CanvasHistory): CanvasHistory {
  const next = history.future[0];
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: structuredClone(next),
    future: history.future.slice(1),
  };
}

export function applyCanvasHistory(board: CanvasBoard, history: CanvasHistory): CanvasBoard {
  return {
    ...board,
    nodes: structuredClone(history.present.nodes),
    edges: structuredClone(history.present.edges),
    groups: structuredClone(history.present.groups ?? []),
  };
}
