import type { CanvasBoard, CanvasNode } from "../../shared/canvas";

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

export type CanvasSnapGuide = {
  axis: "x" | "y";
  position: number;
  from: number;
  to: number;
  source: "peer" | "grid";
};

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

function nearestMatch(value: number, candidates: number[], threshold: number) {
  let best: { delta: number; target: number } | null = null;
  let bestDistance = threshold + 1;
  for (const candidate of candidates) {
    const delta = candidate - value;
    const distance = Math.abs(delta);
    if (distance <= threshold && distance < bestDistance) {
      best = { delta, target: candidate };
      bestDistance = distance;
    }
  }
  return best;
}

export function snapCanvasDelta({ nodes, movingIds, origins, dx, dy, sizes, grid = 10, threshold = 7, disabled = false }: SnapInput) {
  if (disabled || !movingIds.length) return { dx, dy, guides: [] as CanvasSnapGuide[] };

  const moving = new Set(movingIds);
  const primary = nodes.find((node) => moving.has(node.id) && origins[node.id]);
  if (!primary) return { dx, dy, guides: [] as CanvasSnapGuide[] };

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
  let peerMinX = movingLeft;
  let peerMaxX = movingRight;
  let peerMinY = movingTop;
  let peerMaxY = movingBottom;
  for (const node of nodes) {
    if (moving.has(node.id)) continue;
    const size = sizeFor(node.id, sizes);
    xCandidates.push(node.x, node.x + size.width / 2, node.x + size.width);
    yCandidates.push(node.y, node.y + size.height / 2, node.y + size.height);
    peerMinX = Math.min(peerMinX, node.x);
    peerMaxX = Math.max(peerMaxX, node.x + size.width);
    peerMinY = Math.min(peerMinY, node.y);
    peerMaxY = Math.max(peerMaxY, node.y + size.height);
  }

  const xMatches = [
    nearestMatch(movingLeft, xCandidates, threshold),
    nearestMatch(movingCenterX, xCandidates, threshold),
    nearestMatch(movingRight, xCandidates, threshold),
  ].filter((value): value is { delta: number; target: number } => value !== null);
  const yMatches = [
    nearestMatch(movingTop, yCandidates, threshold),
    nearestMatch(movingCenterY, yCandidates, threshold),
    nearestMatch(movingBottom, yCandidates, threshold),
  ].filter((value): value is { delta: number; target: number } => value !== null);

  const peerX = xMatches.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))[0];
  const peerY = yMatches.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))[0];
  const gridTargetX = Math.round(movingLeft / grid) * grid;
  const gridTargetY = Math.round(movingTop / grid) * grid;
  const gridX = gridTargetX - movingLeft;
  const gridY = gridTargetY - movingTop;
  const guides: CanvasSnapGuide[] = [];

  if (peerX) guides.push({ axis: "x", position: peerX.target, from: peerMinY - 40, to: peerMaxY + 40, source: "peer" });
  if (peerY) guides.push({ axis: "y", position: peerY.target, from: peerMinX - 40, to: peerMaxX + 40, source: "peer" });

  return {
    dx: dx + (peerX?.delta ?? gridX),
    dy: dy + (peerY?.delta ?? gridY),
    guides,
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

export function autoArrangeCanvasFlow(
  board: CanvasBoard,
  sizes: Record<string, CanvasNodeSize>,
  ids?: Iterable<string>,
  options: { columnGap?: number; rowGap?: number } = {},
): CanvasBoard {
  const columnGap = options.columnGap ?? 110;
  const rowGap = options.rowGap ?? 54;
  const chosen = ids ? new Set(ids) : new Set(board.nodes.map((node) => node.id));
  const selected = board.nodes.filter((node) => chosen.has(node.id));
  if (selected.length < 2) return board;

  const selectedSet = new Set(selected.map((node) => node.id));
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  selected.forEach((node) => { incoming.set(node.id, 0); outgoing.set(node.id, []); });
  for (const edge of board.edges) {
    if (!selectedSet.has(edge.source) || !selectedSet.has(edge.target)) continue;
    outgoing.get(edge.source)?.push(edge.target);
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
  }

  const roots = selected.filter((node) => (incoming.get(node.id) ?? 0) === 0).sort((a, b) => a.y - b.y || a.x - b.x);
  const queue = roots.length ? roots.map((node) => ({ id: node.id, level: 0 })) : [{ id: selected[0].id, level: 0 }];
  const levelById = new Map<string, number>();
  while (queue.length) {
    const current = queue.shift()!;
    const known = levelById.get(current.id);
    if (known != null && known >= current.level) continue;
    levelById.set(current.id, current.level);
    for (const target of outgoing.get(current.id) ?? []) queue.push({ id: target, level: current.level + 1 });
  }
  for (const node of selected) if (!levelById.has(node.id)) levelById.set(node.id, 0);

  const levels = new Map<number, CanvasNode[]>();
  for (const node of selected) {
    const level = levelById.get(node.id) ?? 0;
    const bucket = levels.get(level) ?? [];
    bucket.push(node);
    levels.set(level, bucket);
  }
  for (const bucket of levels.values()) bucket.sort((a, b) => a.y - b.y || a.x - b.x);

  const minX = Math.min(...selected.map((node) => node.x));
  const minY = Math.min(...selected.map((node) => node.y));
  const levelKeys = [...levels.keys()].sort((a, b) => a - b);
  const columnX = new Map<number, number>();
  let x = minX;
  for (const level of levelKeys) {
    columnX.set(level, x);
    const widest = Math.max(...(levels.get(level) ?? []).map((node) => sizeFor(node.id, sizes).width));
    x += widest + columnGap;
  }

  const patches = new Map<string, Point>();
  for (const level of levelKeys) {
    let y = minY;
    for (const node of levels.get(level) ?? []) {
      patches.set(node.id, { x: columnX.get(level) ?? minX, y });
      y += sizeFor(node.id, sizes).height + rowGap;
    }
  }

  return {
    ...board,
    nodes: board.nodes.map((node) => patches.has(node.id) ? { ...node, ...patches.get(node.id)! } : node),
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
