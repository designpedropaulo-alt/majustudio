import type { CanvasEdge, CanvasNode } from "../shared/canvas";

export function canvasAssetForRoles(nodes: CanvasNode[], edges: CanvasEdge[], nodeId: string, roles: CanvasEdge["role"][]) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const edge = edges.find((item) => item.target === nodeId && roles.includes(item.role));
  return edge ? nodeMap.get(edge.source)?.assetId : undefined;
}

export function canvasHasRole(edges: CanvasEdge[], nodeId: string, role: CanvasEdge["role"]) {
  return edges.some((edge) => edge.target === nodeId && edge.role === role);
}
