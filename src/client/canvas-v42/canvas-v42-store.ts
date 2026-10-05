import { EMPTY_CANVAS_BOARD, parseCanvasBoard, type CanvasBoard } from "../../shared/canvas";
import { canvasBoardToV42, mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "./canvas-v42-adapter";

export type V42LoadedProject = {
  projectId: string;
  baseBoard: CanvasBoard;
  snapshot: V42BoardSnapshot;
};

function emptyCanvasBoard(): CanvasBoard {
  return {
    ...EMPTY_CANVAS_BOARD,
    viewport: { ...EMPTY_CANVAS_BOARD.viewport },
    nodes: [],
    edges: [],
    groups: [],
  };
}

export async function loadV42Project(projectId: string): Promise<V42LoadedProject> {
  if (!projectId.trim()) throw new Error("v42_project_id_required");
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, { cache: "no-store" });
  if (!response.ok) throw new Error(`v42_canvas_load_failed:${response.status}`);
  const payload = await response.json() as { board?: unknown };
  const board = payload.board == null ? emptyCanvasBoard() : parseCanvasBoard(payload.board);
  if (!board) throw new Error("v42_canvas_invalid_board");
  return { projectId, baseBoard: board, snapshot: canvasBoardToV42(board) };
}

export async function saveV42Board(projectId: string, board: CanvasBoard): Promise<CanvasBoard> {
  if (!projectId.trim()) throw new Error("v42_project_id_required");
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ board }),
  });
  if (!response.ok) throw new Error(`v42_canvas_save_failed:${response.status}`);
  return board;
}

export async function saveV42Project(input: {
  projectId: string;
  snapshot: V42BoardSnapshot;
  baseBoard: CanvasBoard;
}): Promise<CanvasBoard> {
  if (!input.projectId.trim()) throw new Error("v42_project_id_required");
  const board = mergeV42IntoCanvasBoard(input.snapshot, input.baseBoard);
  return saveV42Board(input.projectId, board);
}
