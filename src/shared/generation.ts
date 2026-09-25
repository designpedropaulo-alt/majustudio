import type {
  CanvasBoard,
  CanvasEdgeRole,
  CanvasImageMode,
  CanvasIdentityMode,
  CanvasNode,
  CanvasReferenceItem,
  CanvasRunStatus,
  CanvasVideoEngine,
} from "./canvas";

export type GenerationKind = "image_single" | "image_batch" | "video_replicate" | "video_animate";
export type GenerationEngine = "chatgpt" | "poyo_kling" | "poyo_seed";
export type GenerationStatus = CanvasRunStatus;

export type GenerationReference = {
  sourceNodeId: string;
  sourceKind: CanvasNode["kind"];
  role: CanvasEdgeRole;
  assetId?: string;
  text?: string;
  name?: string;
};

export type GenerationDnaSnapshot = {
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

export type GenerationControls = {
  composition: Exclude<CanvasImageMode, "replace">;
  clothes: CanvasImageMode;
  scene: CanvasImageMode;
  identity: CanvasIdentityMode;
};

export type GenerationItemRequest = {
  version: 2;
  projectId: string;
  runSourceNodeId: string;
  itemId: string;
  ordinal: number;
  kind: GenerationKind;
  engine: GenerationEngine;
  prompt: string;
  controls: GenerationControls;
  references: GenerationReference[];
  dna: GenerationDnaSnapshot | null;
  video: null | {
    engine: CanvasVideoEngine;
    durationSeconds: number;
    estimatedCredits: number | null;
  };
  createdAt: string;
};

export type GenerationRunRequest = {
  version: 2;
  projectId: string;
  sourceNodeId: string;
  kind: GenerationKind;
  engine: GenerationEngine;
  itemCount: number;
  createdAt: string;
};

export type GenerationItem = {
  id: string;
  runId: string;
  ordinal: number;
  status: GenerationStatus;
  progress: number;
  stage: string;
  request: GenerationItemRequest;
  resultAssetId: string | null;
  providerJobId: string | null;
  estimatedCredits: number | null;
  actualCredits: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type GenerationRun = {
  id: string;
  projectId: string;
  sourceNodeId: string;
  kind: GenerationKind;
  engine: GenerationEngine;
  status: GenerationStatus;
  progress: number;
  stage: string;
  request: GenerationRunRequest;
  itemCount: number;
  completedCount: number;
  failedCount: number;
  estimatedCredits: number | null;
  actualCredits: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  items: GenerationItem[];
};

export const GENERATION_PROGRESS = {
  created: { progress: 0, stage: "Pedido criado" },
  queued: { progress: 10, stage: "Na fila" },
  claimed: { progress: 20, stage: "Agent assumiu" },
  references: { progress: 30, stage: "Preparando referências" },
  sending: { progress: 40, stage: "Enviando para geração" },
  generating: { progress: 55, stage: "Gerando" },
  received: { progress: 80, stage: "Resultado recebido" },
  saving: { progress: 90, stage: "Salvando resultado" },
  completed: { progress: 100, stage: "Concluído" },
} as const;

export function normalizeGenerationProgress(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function promptFromIncoming(sourceNode: CanvasNode, board: CanvasBoard) {
  const incoming = board.edges.filter((edge) => edge.target === sourceNode.id);
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const parts: string[] = [];
  if (sourceNode.text.trim()) parts.push(sourceNode.text.trim());
  for (const edge of incoming) {
    if (edge.role !== "prompt") continue;
    const source = nodes.get(edge.source);
    if (source?.text.trim()) parts.push(source.text.trim());
  }
  return parts.join("\n\n").trim();
}

function incomingReferences(sourceNode: CanvasNode, board: CanvasBoard, resolveAssetId?: (node: CanvasNode) => string | undefined) {
  const incoming = board.edges.filter((edge) => edge.target === sourceNode.id);
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const references: GenerationReference[] = [];
  for (const edge of incoming) {
    if (edge.role === "prompt" || edge.role === "identity" || edge.role === "batch") continue;
    const source = nodes.get(edge.source);
    if (!source) continue;
    references.push({
      sourceNodeId: source.id,
      sourceKind: source.kind,
      role: edge.role,
      assetId: resolveAssetId?.(source) ?? source.assetId,
      text: source.text.trim() || undefined,
      name: source.title,
    });
  }
  return references;
}

function batchItemsForImage(sourceNode: CanvasNode, board: CanvasBoard) {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const batches = board.edges
    .filter((edge) => edge.target === sourceNode.id && edge.role === "batch")
    .map((edge) => nodes.get(edge.source))
    .filter((node): node is CanvasNode => !!node && (node.kind === "reference_batch" || node.kind === "result_batch"));

  const items: CanvasReferenceItem[] = [];
  for (const batch of batches) {
    if (batch.kind === "reference_batch") items.push(...(batch.referenceItems ?? []));
    if (batch.kind === "result_batch") {
      for (const result of batch.resultItems ?? []) {
        items.push({ id: result.id, name: result.name ?? result.id, assetId: result.assetId, assetUrl: result.assetUrl, role: "reference", instruction: "" });
      }
    }
  }
  return items;
}

function engineForNode(sourceNode: CanvasNode): GenerationEngine {
  if (sourceNode.kind === "image") return "chatgpt";
  return sourceNode.videoEngine === "seed" ? "poyo_seed" : "poyo_kling";
}

function kindForNode(sourceNode: CanvasNode, batchCount: number): GenerationKind {
  if (sourceNode.kind === "image") return batchCount > 0 ? "image_batch" : "image_single";
  if (sourceNode.kind === "video_replicate") return "video_replicate";
  if (sourceNode.kind === "video_animate") return "video_animate";
  throw new Error("source_node_not_generatable");
}

export function buildGenerationRequests(input: {
  projectId: string;
  sourceNode: CanvasNode;
  board: CanvasBoard;
  dna: GenerationDnaSnapshot | null;
  resolveAssetId?: (node: CanvasNode) => string | undefined;
  now?: string;
}) {
  const { projectId, sourceNode, board, dna, resolveAssetId } = input;
  if (!["image", "video_replicate", "video_animate"].includes(sourceNode.kind)) throw new Error("source_node_not_generatable");

  const createdAt = input.now ?? new Date().toISOString();
  const globalPrompt = promptFromIncoming(sourceNode, board);
  const globalReferences = incomingReferences(sourceNode, board, resolveAssetId);
  const batchItems = sourceNode.kind === "image" ? batchItemsForImage(sourceNode, board) : [];
  const kind = kindForNode(sourceNode, batchItems.length);
  const engine = engineForNode(sourceNode);
  const controls: GenerationControls = {
    composition: sourceNode.composition,
    clothes: sourceNode.clothes,
    scene: sourceNode.scene,
    identity: sourceNode.identity,
  };
  const dnaSnapshot = sourceNode.identity === "maju" ? dna : null;

  const itemInputs = batchItems.length > 0 ? batchItems : [null];
  const items: GenerationItemRequest[] = itemInputs.map((batchItem, ordinal) => {
    const references = [...globalReferences];
    const promptParts = [globalPrompt];
    if (batchItem) {
      references.unshift({
        sourceNodeId: batchItem.id,
        sourceKind: "reference_batch",
        role: batchItem.role,
        assetId: batchItem.assetId,
        text: batchItem.instruction || undefined,
        name: batchItem.name,
      });
      if (batchItem.instruction.trim()) promptParts.push(batchItem.instruction.trim());
    }

    return {
      version: 2,
      projectId,
      runSourceNodeId: sourceNode.id,
      itemId: batchItem?.id ?? `${sourceNode.id}-single`,
      ordinal,
      kind,
      engine,
      prompt: promptParts.filter(Boolean).join("\n\n").trim(),
      controls,
      references,
      dna: dnaSnapshot,
      video: sourceNode.kind === "image" ? null : {
        engine: sourceNode.videoEngine ?? "kling",
        durationSeconds: Math.max(1, Math.round(sourceNode.videoDurationSeconds ?? 5)),
        estimatedCredits: typeof sourceNode.estimatedCredits === "number" ? sourceNode.estimatedCredits : null,
      },
      createdAt,
    };
  });

  return {
    run: {
      version: 2 as const,
      projectId,
      sourceNodeId: sourceNode.id,
      kind,
      engine,
      itemCount: items.length,
      createdAt,
    },
    items,
  };
}
