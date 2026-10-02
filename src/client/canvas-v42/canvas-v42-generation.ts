import type { CanvasBoard } from "../../shared/canvas";
import type { ImageGenerationConfig } from "../../shared/image-generation-config";
import { executeCanvasImageGeneration, type GenerationExecutionStatus } from "../generation-client";
import { canvasBoardToV42, mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "./canvas-v42-adapter";

type ImageExecutor = (args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  onStatus?: (status: GenerationExecutionStatus) => void;
}) => Promise<{
  board: CanvasBoard;
  job: { id: string; providerKey?: string | null };
}>;

export type V42ImageGenerationInput = {
  projectId: string;
  sourceNodeId: string;
  quantity: 1 | 2 | 3 | 4;
  snapshot: V42BoardSnapshot;
  baseBoard: CanvasBoard;
  config?: ImageGenerationConfig;
  onStatus?: (status: GenerationExecutionStatus & { completed: number; total: number }) => void;
};

export type V42ImageGenerationOutput = {
  board: CanvasBoard;
  snapshot: V42BoardSnapshot;
};

const DEFAULT_V42_IMAGE_CONFIG: ImageGenerationConfig = {
  model: "gpt-image-2.5-flare",
  quality: "medium",
  resolution: "2K",
  aspectRatio: "4:5",
};

export async function executeV42ImageGeneration(
  input: V42ImageGenerationInput,
  executor: ImageExecutor = executeCanvasImageGeneration,
): Promise<V42ImageGenerationOutput> {
  if (!input.projectId.trim()) throw new Error("v42_generation_project_required");
  const visualNode = input.snapshot.nodes.find((node) => node.id === input.sourceNodeId);
  if (!visualNode || visualNode.kind !== "image") throw new Error("v42_generation_image_node_required");

  let board = mergeV42IntoCanvasBoard(input.snapshot, input.baseBoard);
  board = {
    ...board,
    nodes: board.nodes.map((node) => node.id === input.sourceNodeId
      ? {
          ...node,
          text: visualNode.prompt,
          imageGenerationConfig: input.config ?? DEFAULT_V42_IMAGE_CONFIG,
        }
      : node),
  };

  for (let index = 0; index < input.quantity; index += 1) {
    const completedBefore = index;
    const execution = await executor({
      projectId: input.projectId,
      sourceNodeId: input.sourceNodeId,
      board,
      onStatus: (status) => input.onStatus?.({ ...status, completed: completedBefore, total: input.quantity }),
    });
    board = execution.board;
    input.onStatus?.({
      status: "succeeded",
      progress: Math.round(((index + 1) / input.quantity) * 100),
      stage: index + 1 < input.quantity ? `Variação ${index + 1}/${input.quantity} concluída` : "Concluído",
      jobId: execution.job.id,
      providerKey: execution.job.providerKey,
      completed: index + 1,
      total: input.quantity,
    });
  }

  return { board, snapshot: canvasBoardToV42(board) };
}
