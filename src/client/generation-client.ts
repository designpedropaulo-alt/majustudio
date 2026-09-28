import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
import type { GenerationPreflightSnapshot } from "../shared/generation";
import type { GenerationJob, GenerationResult } from "../shared/generation-execution";

type PreflightResponse = { preflight?: GenerationPreflightSnapshot; error?: string };
type JobResponse = { job?: GenerationJob; result?: GenerationResult | null; error?: string };

async function json<T>(response: Response): Promise<T> {
  return await response.json() as T;
}

export async function executeCanvasImageGeneration(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  const save = await fetch(`/api/projects/${args.projectId}/canvas`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ board: args.board }),
  });
  if (!save.ok) throw new Error("canvas_save_failed");

  const preflightResponse = await fetch("/api/generation-preflights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: args.projectId, sourceNodeId: args.sourceNodeId }),
  });
  const preflightPayload = await json<PreflightResponse>(preflightResponse);
  if (!preflightResponse.ok || !preflightPayload.preflight) {
    const issue = preflightPayload.preflight?.issues?.[0]?.message;
    throw new Error(issue || preflightPayload.error || "preflight_failed");
  }

  const preflight = preflightPayload.preflight;
  const jobResponse = await fetch("/api/generation-jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas:${args.sourceNodeId}:${preflight.id}` }),
  });
  const jobPayload = await json<JobResponse>(jobResponse);
  if (!jobResponse.ok || !jobPayload.job || !jobPayload.result || jobPayload.job.status !== "succeeded") {
    throw new Error(jobPayload.job?.errorCode || jobPayload.error || "generation_failed");
  }

  const canvasResponse = await fetch(`/api/projects/${args.projectId}/canvas`, { cache: "no-store" });
  if (!canvasResponse.ok) throw new Error("canvas_reload_failed");
  const canvasPayload = await json<{ board?: unknown }>(canvasResponse);
  const board = parseCanvasBoard(canvasPayload.board);
  if (!board) throw new Error("canvas_reload_invalid");
  return { board, job: jobPayload.job, result: jobPayload.result };
}
