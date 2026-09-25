import type { CanvasBoard, CanvasEdgeRole, CanvasImageMode, CanvasIdentityMode, CanvasNode } from "./canvas";

export type ImageGenerationJobStatus = "pending" | "claimed" | "running" | "completed" | "failed";

export type ImageGenerationReference = {
  sourceNodeId: string;
  sourceKind: CanvasNode["kind"];
  role: CanvasEdgeRole;
  assetId?: string;
  text?: string;
};

export type ImageGenerationDnaSnapshot = {
  profileId: "maju";
  traits: unknown;
  rules: string[];
  authorityAssetIds: {
    face: string | null;
    halfBody: string | null;
    fullBody: string | null;
    back: string | null;
  };
};

export type ImageGenerationRequest = {
  version: 1;
  projectId: string;
  sourceNodeId: string;
  prompt: string;
  controls: {
    composition: Exclude<CanvasImageMode, "replace">;
    clothes: CanvasImageMode;
    scene: CanvasImageMode;
    identity: CanvasIdentityMode;
  };
  references: ImageGenerationReference[];
  dna: ImageGenerationDnaSnapshot | null;
  createdAt: string;
};

export type ImageGenerationJob = {
  id: string;
  projectId: string;
  sourceNodeId: string;
  status: ImageGenerationJobStatus;
  progress: number;
  stage: string;
  request: ImageGenerationRequest;
  resultAssetId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  agentId: string | null;
  claimedAt: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export const IMAGE_GENERATION_PROGRESS = {
  created: { progress: 0, stage: "Pedido criado" },
  queued: { progress: 10, stage: "Na fila" },
  claimed: { progress: 20, stage: "Agent assumiu" },
  references: { progress: 30, stage: "Preparando referências" },
  sending: { progress: 40, stage: "Enviando para geração" },
  generating: { progress: 55, stage: "Gerando imagem" },
  received: { progress: 80, stage: "Resultado recebido" },
  saving: { progress: 90, stage: "Salvando resultado" },
  completed: { progress: 100, stage: "Concluído" },
} as const;

export function isImageGenerationJobStatus(value: unknown): value is ImageGenerationJobStatus {
  return value === "pending" || value === "claimed" || value === "running" || value === "completed" || value === "failed";
}

export function normalizeGenerationProgress(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(100, Math.round(number)));
}

export function isCanvasBoard(value: unknown): value is CanvasBoard {
  if (!value || typeof value !== "object") return false;
  const board = value as Partial<CanvasBoard>;
  return board.version === 1 && Array.isArray(board.nodes) && Array.isArray(board.edges) && !!board.viewport;
}

export function buildImageGenerationRequest(input: {
  projectId: string;
  sourceNode: CanvasNode;
  board: CanvasBoard;
  dna: ImageGenerationDnaSnapshot | null;
  resolveAssetId?: (node: CanvasNode) => string | undefined;
  now?: string;
}): ImageGenerationRequest {
  const { projectId, sourceNode, board, dna, resolveAssetId } = input;
  if (sourceNode.kind !== "image") throw new Error("source_node_must_be_image");

  const incoming = board.edges.filter((edge) => edge.target === sourceNode.id);
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const references: ImageGenerationReference[] = [];
  const promptParts: string[] = [];

  if (sourceNode.text.trim()) promptParts.push(sourceNode.text.trim());

  for (const edge of incoming) {
    const source = nodes.get(edge.source);
    if (!source) continue;

    if (edge.role === "prompt" && source.text.trim()) {
      promptParts.push(source.text.trim());
    }

    references.push({
      sourceNodeId: source.id,
      sourceKind: source.kind,
      role: edge.role,
      assetId: resolveAssetId?.(source),
      text: source.text.trim() || undefined,
    });
  }

  return {
    version: 1,
    projectId,
    sourceNodeId: sourceNode.id,
    prompt: promptParts.join("\n\n").trim(),
    controls: {
      composition: sourceNode.composition,
      clothes: sourceNode.clothes,
      scene: sourceNode.scene,
      identity: sourceNode.identity,
    },
    references,
    dna: sourceNode.identity === "maju" ? dna : null,
    createdAt: input.now ?? new Date().toISOString(),
  };
}
