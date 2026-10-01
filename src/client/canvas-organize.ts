import type { CanvasBoard, CanvasNode } from "../shared/canvas";

export type CanvasNodeSize = { width: number; height: number };
export type CanvasOrganizeAction =
  | "align-left"
  | "align-center-x"
  | "align-right"
  | "align-top"
  | "align-center-y"
  | "align-bottom"
  | "distribute-horizontal"
  | "distribute-vertical";

type Point = { x: number; y: number };
type SnapInput = {
  nodes: CanvasNode[];
  movingIds: string[];
  origins: Record<string, Point>;
  dx: number;
  dy: number;
  sizes: Record<string, CanvasNodeSize>;
  grid?: number;
  threshold?: number;
  disabled?: boolean;
};

const DEFAULT_W = 190;
const DEFAULT_H = 140;

function sizeFor(id: string, sizes: Record<string, CanvasNodeSize>) {
  return sizes[id] ?? { width: DEFAULT_W, height: DEFAULT_H };
}

function nearestDelta(value: number, candidates: number[], threshold: number) {
  let best: number | null = null;
  let bestDistance = threshold + 1;
  for (const candidate of candidates) {
    const delta = candidate - value;
    const distance = Math.abs(delta);
    if (distance <= threshold && distance < bestDistance) {
      best = delta;
      bestDistance = distance;
    }
  }
  return best;
}

export function snapCanvasDelta({ nodes, movingIds, origins, dx, dy, sizes, grid = 10, threshold = 7, disabled = false }: SnapInput) {
  if (disabled || !movingIds.length) return { dx, dy };

  const moving = new Set(movingIds);
  const primary = nodes.find((node) => moving.has(node.id) && origins[node.id]);
  if (!primary) return { dx, dy };

  const primaryOrigin = origins[primary.id];
  const primarySize = sizeFor(primary.id, sizes);
  const movingLeft = primaryOrigin.x + dx;
  const movingTop = primaryOrigin.y + dy;
  const movingCenterX = movingLeft + primarySize.width / 2;
  const movingCenterY = movingTop + primarySize.height / 2;
  const movingRight = movingLeft + primarySize.width;
  const movingBottom = movingTop + primarySize.height;

  const xCandidates: number[] = [];
  const yCandidates: number[] = [];
  for (const node of nodes) {
    if (moving.has(node.id)) continue;
    const size = sizeFor(node.id, sizes);
    xCandidates.push(node.x, node.x + size.width / 2, node.x + size.width);
    yCandidates.push(node.y, node.y + size.height / 2, node.y + size.height);
  }

  const xCorrections = [
    nearestDelta(movingLeft, xCandidates, threshold),
    nearestDelta(movingCenterX, xCandidates, threshold),
    nearestDelta(movingRight, xCandidates, threshold),
  ].filter((value): value is number => value !== null);
  const yCorrections = [
    nearestDelta(movingTop, yCandidates, threshold),
    nearestDelta(movingCenterY, yCandidates, threshold),
    nearestDelta(movingBottom, yCandidates, threshold),
  ].filter((value): value is number => value !== null);

  const peerX = xCorrections.sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  const peerY = yCorrections.sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  const gridX = Math.round(movingLeft / grid) * grid - movingLeft;
  const gridY = Math.round(movingTop / grid) * grid - movingTop;

  return {
    dx: dx + (peerX ?? gridX),
    dy: dy + (peerY ?? gridY),
  };
}

function selectedNodes(board: CanvasBoard, ids: Iterable<string>) {
  const chosen = new Set(ids);
  return board.nodes.filter((node) => chosen.has(node.id));
}

export function organizeCanvasSelection(
  board: CanvasBoard,
  ids: Iterable<string>,
  sizes: Record<string, CanvasNodeSize>,
  action: CanvasOrganizeAction,
): CanvasBoard {
  const selected = selectedNodes(board, ids);
  if (selected.length < 2) return board;
  if (action.startsWith("distribute-") && selected.length < 3) return board;

  const chosen = new Set(selected.map((node) => node.id));
  const frames = selected.map((node) => {
    const size = sizeFor(node.id, sizes);
    return {
      node,
      width: size.width,
      height: size.height,
      left: node.x,
      right: node.x + size.width,
      top: node.y,
      bottom: node.y + size.height,
      centerX: node.x + size.width / 2,
      centerY: node.y + size.height / 2,
    };
  });

  const minLeft = Math.min(...frames.map((frame) => frame.left));
  const maxRight = Math.max(...frames.map((frame) => frame.right));
  const minTop = Math.min(...frames.map((frame) => frame.top));
  const maxBottom = Math.max(...frames.map((frame) => frame.bottom));
  const centerX = (minLeft + maxRight) / 2;
  const centerY = (minTop + maxBottom) / 2;
  const patches = new Map<string, Point>();

  if (action === "align-left") frames.forEach((frame) => patches.set(frame.node.id, { x: minLeft, y: frame.node.y }));
  else if (action === "align-center-x") frames.forEach((frame) => patches.set(frame.node.id, { x: centerX - frame.width / 2, y: frame.node.y }));
  else if (action === "align-right") frames.forEach((frame) => patches.set(frame.node.id, { x: maxRight - frame.width, y: frame.node.y }));
  else if (action === "align-top") frames.forEach((frame) => patches.set(frame.node.id, { x: frame.node.x, y: minTop }));
  else if (action === "align-center-y") frames.forEach((frame) => patches.set(frame.node.id, { x: frame.node.x, y: centerY - frame.height / 2 }));
  else if (action === "align-bottom") frames.forEach((frame) => patches.set(frame.node.id, { x: frame.node.x, y: maxBottom - frame.height }));
  else if (action === "distribute-horizontal") {
    const ordered = [...frames].sort((a, b) => a.left - b.left);
    const occupied = ordered.reduce((sum, frame) => sum + frame.width, 0);
    const gap = (maxRight - minLeft - occupied) / (ordered.length - 1);
    let cursor = minLeft;
    for (const frame of ordered) {
      patches.set(frame.node.id, { x: cursor, y: frame.node.y });
      cursor += frame.width + gap;
    }
  } else if (action === "distribute-vertical") {
    const ordered = [...frames].sort((a, b) => a.top - b.top);
    const occupied = ordered.reduce((sum, frame) => sum + frame.height, 0);
    const gap = (maxBottom - minTop - occupied) / (ordered.length - 1);
    let cursor = minTop;
    for (const frame of ordered) {
      patches.set(frame.node.id, { x: frame.node.x, y: cursor });
      cursor += frame.height + gap;
    }
  }

  return {
    ...board,
    nodes: board.nodes.map((node) => {
      if (!chosen.has(node.id)) return node;
      const patch = patches.get(node.id);
      return patch ? { ...node, ...patch } : node;
    }),
  };
}

export function nudgeCanvasSelection(board: CanvasBoard, ids: Iterable<string>, dx: number, dy: number): CanvasBoard {
  const chosen = new Set(ids);
  if (!chosen.size || (!dx && !dy)) return board;
  return {
    ...board,
    nodes: board.nodes.map((node) => chosen.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node),
  };
}
