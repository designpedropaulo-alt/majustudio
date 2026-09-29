import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
import type { ImageAnimationConfig } from "../shared/image-animation-config";
import type { GenerationPreflightSnapshot } from "../shared/generation";
import type { GenerationJob, GenerationResult } from "../shared/generation-execution";

type PreflightResponse = { preflight?: GenerationPreflightSnapshot; error?: string };
type JobResponse = { job?: GenerationJob; result?: GenerationResult | null; error?: string };

async function json<T>(response: Response): Promise<T> {
  return await response.json() as T;
}

async function preparePreflight(args: { projectId: string; sourceNodeId: string; board: CanvasBoard }) {
  const save = await fetch(`/api/projects/${args.projectId}/canvas`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ board: args.board }),
  });
  if (!save.ok) throw new Error("canvas_save_failed");

  const response = await fetch("/api/generation-preflights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: args.projectId, sourceNodeId: args.sourceNodeId }),
  });
  const payload = await json<PreflightResponse>(response);
  if (!response.ok || !payload.preflight) {
    const issue = payload.preflight?.issues?.[0]?.message;
    throw new Error(issue || payload.error || "preflight_failed");
  }
  return payload.preflight;
}

async function reloadCanvas(projectId: string) {
  const response = await fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" });
  if (!response.ok) throw new Error("canvas_reload_failed");
  const payload = await json<{ board?: unknown }>(response);
  const board = parseCanvasBoard(payload.board);
  if (!board) throw new Error("canvas_reload_invalid");
  return board;
}

export async function executeCanvasImageGeneration(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  const preflight = await preparePreflight(args);
  const jobResponse = await fetch("/api/generation-jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas:${args.sourceNodeId}:${preflight.id}` }),
  });
  const jobPayload = await json<JobResponse>(jobResponse);
  if (!jobResponse.ok || !jobPayload.job || !jobPayload.result || jobPayload.job.status !== "succeeded") {
    throw new Error(jobPayload.job?.errorCode || jobPayload.error || "generation_failed");
  }
  return { board: await reloadCanvas(args.projectId), job: jobPayload.job, result: jobPayload.result };
}

export async function executeCanvasVideoReplication(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  const preflight = await preparePreflight(args);
  if (preflight.kind !== "video_replicate") throw new Error("invalid_motion_transfer_preflight");
  const jobResponse = await fetch("/api/video-generation-jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas-motion:${args.sourceNodeId}:${preflight.id}` }),
  });
  const jobPayload = await json<JobResponse>(jobResponse);
  if (!jobResponse.ok || !jobPayload.job || !jobPayload.result || jobPayload.job.status !== "succeeded") {
    throw new Error(jobPayload.job?.errorCode || jobPayload.error || "motion_transfer_failed");
  }
  return { board: await reloadCanvas(args.projectId), job: jobPayload.job, result: jobPayload.result };
}

export async function executeCanvasImageAnimation(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  config: ImageAnimationConfig;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  const preflight = await preparePreflight(args);
  if (preflight.kind !== "video_animate") throw new Error("invalid_image_animation_preflight");
  const jobResponse = await fetch("/api/image-animation-jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      preflightId: preflight.id,
      idempotencyKey: `canvas-animate:${args.sourceNodeId}:${preflight.id}`,
      config: args.config,
    }),
  });
  const jobPayload = await json<JobResponse>(jobResponse);
  if (!jobResponse.ok || !jobPayload.job || !jobPayload.result || jobPayload.job.status !== "succeeded") {
    throw new Error(jobPayload.job?.errorCode || jobPayload.error || "image_animation_failed");
  }
  return { board: await reloadCanvas(args.projectId), job: jobPayload.job, result: jobPayload.result };
}
