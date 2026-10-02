import {
  parseCanvasBoard,
  type CanvasBoard,
  type CanvasNode,
} from "../../shared/canvas";
import {
  estimatedImageCredits,
  type ImageGenerationConfig,
} from "../../shared/image-generation-config";
import {
  executeCanvasImageGeneration,
  type GenerationExecutionStatus,
} from "../generation-client";

const RESULT_KINDS = new Set(["result_image", "result_video", "result_batch"]);

function storageKey(projectId: string) {
  return `majustudio-canvas:${projectId}`;
}

export async function loadComposerCanvas(projectId: string): Promise<CanvasBoard> {
  const response = await fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" });
  if (!response.ok) throw new Error("canvas_reload_failed");
  const payload = await response.json() as { board?: unknown };
  const board = parseCanvasBoard(payload.board);
  if (!board) throw new Error("canvas_reload_invalid");
  return board;
}

export async function persistComposerCanvas(projectId: string, board: CanvasBoard) {
  localStorage.setItem(storageKey(projectId), JSON.stringify(board));
  const response = await fetch(`/api/projects/${projectId}/canvas`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ board }),
  });
  if (!response.ok) throw new Error("canvas_save_failed");
}

function nextComposerSlot(board: CanvasBoard) {
  const visible = board.nodes.filter((node) => !RESULT_KINDS.has(node.kind));
  const startX = 120;
  const startY = 120;
  const stepX = 240;
  const stepY = 330;
  const columns = 4;

  for (let index = 0; index < 120; index += 1) {
    const x = startX + (index % columns) * stepX;
    const y = startY + Math.floor(index / columns) * stepY;
    const occupied = visible.some((node) => Math.abs(node.x - x) < 190 && Math.abs(node.y - y) < 260);
    if (!occupied) return { x, y };
  }

  const maxY = visible.length ? Math.max(...visible.map((node) => node.y)) : startY;
  return { x: startX, y: maxY + stepY };
}

function makeComposerImageNode(board: CanvasBoard, prompt: string, config: ImageGenerationConfig): CanvasNode {
  const slot = nextComposerSlot(board);
  return {
    id: crypto.randomUUID(),
    kind: "image",
    x: slot.x,
    y: slot.y,
    title: "Imagem",
    text: prompt,
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
    imageGenerationConfig: { ...config },
    estimatedCredits: estimatedImageCredits(config),
    runStatus: "pending",
    stage: "Preparando",
  };
}

function patchSource(board: CanvasBoard, sourceNodeId: string, patch: Partial<CanvasNode>): CanvasBoard {
  return {
    ...board,
    nodes: board.nodes.map((node) => node.id === sourceNodeId ? { ...node, ...patch } : node),
  };
}

export type ComposerBatchStatus = {
  variation: number;
  quantity: number;
  status: GenerationExecutionStatus;
};

export async function executeMainComposerImageBatch(args: {
  projectId: string;
  prompt: string;
  config: ImageGenerationConfig;
  quantity: 1 | 2 | 3 | 4;
  onReserved?: (sourceNodeId: string) => void | Promise<void>;
  onStatus?: (status: ComposerBatchStatus) => void;
}): Promise<{ board: CanvasBoard; sourceNodeId: string }> {
  const prompt = args.prompt.trim();
  if (!prompt) throw new Error("prompt_required");

  const initialBoard = await loadComposerCanvas(args.projectId);
  const source = makeComposerImageNode(initialBoard, prompt, args.config);
  const reservedBoard: CanvasBoard = { ...initialBoard, nodes: [...initialBoard.nodes, source] };
  await persistComposerCanvas(args.projectId, reservedBoard);
  await args.onReserved?.(source.id);

  let latestBoard = reservedBoard;
  let completed = 0;

  try {
    for (let index = 0; index < args.quantity; index += 1) {
      const variation = index + 1;
      latestBoard = await loadComposerCanvas(args.projectId);
      const readyBoard = patchSource(latestBoard, source.id, {
        runStatus: "pending",
        progress: undefined,
        stage: args.quantity > 1 ? `Variação ${variation} de ${args.quantity}` : "Preparando",
      });
      await persistComposerCanvas(args.projectId, readyBoard);

      const outcome = await executeCanvasImageGeneration({
        projectId: args.projectId,
        sourceNodeId: source.id,
        board: readyBoard,
        onStatus: (status) => args.onStatus?.({ variation, quantity: args.quantity, status }),
      });
      completed += 1;
      latestBoard = patchSource(outcome.board, source.id, {
        runId: outcome.job.id,
        runStatus: completed === args.quantity ? "completed" : "pending",
        progress: completed === args.quantity ? 100 : undefined,
        stage: completed === args.quantity
          ? args.quantity > 1 ? `${args.quantity} variações concluídas` : "Concluído"
          : `${completed} de ${args.quantity} concluídas`,
      });
      await persistComposerCanvas(args.projectId, latestBoard);
    }
  } catch (error) {
    const current = await loadComposerCanvas(args.projectId).catch(() => latestBoard);
    const message = error instanceof Error ? error.message : "Erro na geração";
    latestBoard = patchSource(current, source.id, {
      runStatus: completed > 0 ? "partial" : "failed",
      progress: undefined,
      stage: completed > 0 ? `${completed} de ${args.quantity} concluídas · ${message}` : message,
    });
    await persistComposerCanvas(args.projectId, latestBoard).catch(() => undefined);
    throw error;
  }

  return { board: latestBoard, sourceNodeId: source.id };
}
