import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
import type { ImageAnimationConfig } from "../shared/image-animation-config";
import type { GenerationPreflightSnapshot } from "../shared/generation";
import type { GenerationJob, GenerationResult } from "../shared/generation-execution";
import { GenerationExecutionError, generationExecutionError } from "./generation-error-diagnostics";

type PreflightResponse = { preflight?: GenerationPreflightSnapshot; error?: string };
type JobResponse = { job?: GenerationJob; result?: GenerationResult | null; error?: string };
type ActiveGenerationKind = "image" | "video_replicate" | "video_animate";
type ActiveGeneration = { jobId: string; projectId: string; sourceNodeId: string; kind: ActiveGenerationKind; startedAt: string };
export type GenerationExecutionStatus = {
  status: "preparing" | "queued" | "running" | "succeeded" | "failed";
  progress?: number;
  stage: string;
  jobId?: string;
  providerKey?: string | null;
  errorCode?: string;
  errorCategory?: string;
  retryable?: boolean;
};
type StatusListener = (status: GenerationExecutionStatus) => void;

const JOB_POLL_INTERVAL_MS = 1_200;
const JOB_POLL_TIMEOUT_MS = 10 * 60_000;
const ACTIVE_GENERATION_PREFIX = "majustudio-active-generation";

async function json<T>(response: Response): Promise<T> {
  return await response.json() as T;
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

function activeGenerationKey(projectId: string, sourceNodeId: string, kind: ActiveGenerationKind) {
  return `${ACTIVE_GENERATION_PREFIX}:${projectId}:${sourceNodeId}:${kind}`;
}

function readActiveGeneration(projectId: string, sourceNodeId: string, kind: ActiveGenerationKind): ActiveGeneration | null {
  try {
    const raw = localStorage.getItem(activeGenerationKey(projectId, sourceNodeId, kind));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveGeneration>;
    if (typeof parsed.jobId !== "string" || parsed.projectId !== projectId || parsed.sourceNodeId !== sourceNodeId || parsed.kind !== kind) return null;
    return parsed as ActiveGeneration;
  } catch {
    return null;
  }
}

function writeActiveGeneration(active: ActiveGeneration) {
  localStorage.setItem(activeGenerationKey(active.projectId, active.sourceNodeId, active.kind), JSON.stringify(active));
}

function clearActiveGeneration(projectId: string, sourceNodeId: string, kind: ActiveGenerationKind) {
  localStorage.removeItem(activeGenerationKey(projectId, sourceNodeId, kind));
}

function emitFailure(error: unknown, onStatus?: StatusListener, fallbackError = "generation_failed", job?: GenerationJob) {
  const executionError = generationExecutionError(error, fallbackError, { jobId: job?.id, providerKey: job?.providerKey });
  onStatus?.({
    status: "failed",
    stage: executionError.message,
    jobId: executionError.jobId,
    providerKey: executionError.providerKey,
    errorCode: executionError.code,
    errorCategory: executionError.category,
    retryable: executionError.retryable,
  });
  return executionError;
}

function emitJobStatus(job: GenerationJob, onStatus?: StatusListener) {
  if (!onStatus) return;
  if (job.status === "queued") onStatus({ status: "queued", stage: "Na fila", jobId: job.id, providerKey: job.providerKey });
  else if (job.status === "running") onStatus({ status: "running", stage: "Gerando", jobId: job.id, providerKey: job.providerKey });
  else if (job.status === "succeeded") onStatus({ status: "succeeded", progress: 100, stage: "Concluído", jobId: job.id, providerKey: job.providerKey });
  else if (job.status === "failed") emitFailure(job.errorCode || "generation_failed", onStatus, "generation_failed", job);
}

async function fetchJob(jobId: string): Promise<JobResponse> {
  const response = await fetch(`/api/generation-jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
  const payload = await json<JobResponse>(response);
  if (!response.ok && !payload.job) throw generationExecutionError(payload.error || "generation_status_failed", "generation_status_failed", { jobId });
  return payload;
}

async function waitForTerminalJob(initial: JobResponse, fallbackError: string, onStatus?: StatusListener): Promise<{ job: GenerationJob; result: GenerationResult }> {
  if (!initial.job) throw generationExecutionError(initial.error || fallbackError, fallbackError);
  let payload = initial;
  const deadline = Date.now() + JOB_POLL_TIMEOUT_MS;

  while (true) {
    const job = payload.job;
    if (!job) throw generationExecutionError(payload.error || fallbackError, fallbackError);
    emitJobStatus(job, onStatus);
    if (job.status === "failed") throw generationExecutionError(job.errorCode || payload.error || fallbackError, fallbackError, { jobId: job.id, providerKey: job.providerKey });
    if (job.status === "succeeded") {
      if (!payload.result) throw generationExecutionError(`${fallbackError}_result_missing`, fallbackError, { jobId: job.id, providerKey: job.providerKey });
      return { job, result: payload.result };
    }
    if (job.status !== "queued" && job.status !== "running") throw generationExecutionError(payload.error || fallbackError, fallbackError, { jobId: job.id, providerKey: job.providerKey });
    if (Date.now() >= deadline) throw generationExecutionError(`${fallbackError}_timeout`, fallbackError, { jobId: job.id, providerKey: job.providerKey });

    await sleep(JOB_POLL_INTERVAL_MS);
    payload = await fetchJob(job.id);
  }
}

async function preparePreflight(args: { projectId: string; sourceNodeId: string; board: CanvasBoard }) {
  const save = await fetch(`/api/projects/${args.projectId}/canvas`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ board: args.board }),
  });
  if (!save.ok) throw generationExecutionError("canvas_save_failed");

  const response = await fetch("/api/generation-preflights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: args.projectId, sourceNodeId: args.sourceNodeId }),
  });
  const payload = await json<PreflightResponse>(response);
  if (!response.ok || !payload.preflight) {
    const issue = payload.preflight?.issues?.[0]?.message;
    throw generationExecutionError(issue || payload.error || "preflight_failed", "preflight_failed");
  }
  return payload.preflight;
}

async function reloadCanvas(projectId: string) {
  const response = await fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" });
  if (!response.ok) throw generationExecutionError("canvas_reload_failed");
  const payload = await json<{ board?: unknown }>(response);
  const board = parseCanvasBoard(payload.board);
  if (!board) throw generationExecutionError("canvas_reload_invalid");
  return board;
}

async function resumeActiveGeneration(args: {
  projectId: string;
  sourceNodeId: string;
  kind: ActiveGenerationKind;
  fallbackError: string;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult } | null> {
  const active = readActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
  if (!active) return null;

  let payload: JobResponse;
  try {
    payload = await fetchJob(active.jobId);
  } catch {
    clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
    return null;
  }

  if (payload.job?.status === "failed") {
    clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
    const error = generationExecutionError(payload.job.errorCode || args.fallbackError, args.fallbackError, { jobId: payload.job.id, providerKey: payload.job.providerKey });
    emitFailure(error, args.onStatus, args.fallbackError, payload.job);
    throw error;
  }
  if (!payload.job || (payload.job.status !== "queued" && payload.job.status !== "running" && payload.job.status !== "succeeded")) {
    clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
    return null;
  }

  const completed = await waitForTerminalJob(payload, args.fallbackError, args.onStatus);
  clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
  return { board: await reloadCanvas(args.projectId), ...completed };
}

function rememberJob(projectId: string, sourceNodeId: string, kind: ActiveGenerationKind, payload: JobResponse) {
  if (!payload.job || (payload.job.status !== "queued" && payload.job.status !== "running")) return;
  writeActiveGeneration({
    jobId: payload.job.id,
    projectId,
    sourceNodeId,
    kind,
    startedAt: new Date().toISOString(),
  });
}

async function completeNewJob(args: {
  projectId: string;
  sourceNodeId: string;
  kind: ActiveGenerationKind;
  payload: JobResponse;
  fallbackError: string;
  onStatus?: StatusListener;
}) {
  rememberJob(args.projectId, args.sourceNodeId, args.kind, args.payload);
  const completed = await waitForTerminalJob(args.payload, args.fallbackError, args.onStatus);
  clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
  return { board: await reloadCanvas(args.projectId), ...completed };
}

async function executeWithDiagnostics<T>(run: () => Promise<T>, fallbackError: string, onStatus?: StatusListener): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const executionError = error instanceof GenerationExecutionError ? error : generationExecutionError(error, fallbackError);
    emitFailure(executionError, onStatus, fallbackError, executionError.jobId ? ({ id: executionError.jobId, providerKey: executionError.providerKey } as GenerationJob) : undefined);
    throw executionError;
  }
}

export async function executeCanvasImageGeneration(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  args.onStatus?.({ status: "preparing", stage: "Preparando" });
  return executeWithDiagnostics(async () => {
    const resumed = await resumeActiveGeneration({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "image", fallbackError: "generation_failed", onStatus: args.onStatus });
    if (resumed) return resumed;
    const preflight = await preparePreflight(args);
    const jobResponse = await fetch("/api/generation-jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas:${args.sourceNodeId}:${preflight.id}` }) });
    const jobPayload = await json<JobResponse>(jobResponse);
    if (!jobResponse.ok && !jobPayload.job) throw generationExecutionError(jobPayload.error || "generation_failed", "generation_failed");
    return await completeNewJob({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "image", payload: jobPayload, fallbackError: "generation_failed", onStatus: args.onStatus });
  }, "generation_failed", args.onStatus);
}

export async function executeCanvasVideoReplication(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  args.onStatus?.({ status: "preparing", stage: "Preparando" });
  return executeWithDiagnostics(async () => {
    const resumed = await resumeActiveGeneration({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_replicate", fallbackError: "motion_transfer_failed", onStatus: args.onStatus });
    if (resumed) return resumed;
    const preflight = await preparePreflight(args);
    if (preflight.kind !== "video_replicate") throw generationExecutionError("invalid_motion_transfer_preflight");
    const jobResponse = await fetch("/api/video-generation-jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas-motion:${args.sourceNodeId}:${preflight.id}` }) });
    const jobPayload = await json<JobResponse>(jobResponse);
    if (!jobResponse.ok && !jobPayload.job) throw generationExecutionError(jobPayload.error || "motion_transfer_failed", "motion_transfer_failed");
    return await completeNewJob({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_replicate", payload: jobPayload, fallbackError: "motion_transfer_failed", onStatus: args.onStatus });
  }, "motion_transfer_failed", args.onStatus);
}

export async function executeCanvasImageAnimation(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  config: ImageAnimationConfig;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  args.onStatus?.({ status: "preparing", stage: "Preparando" });
  return executeWithDiagnostics(async () => {
    const resumed = await resumeActiveGeneration({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_animate", fallbackError: "image_animation_failed", onStatus: args.onStatus });
    if (resumed) return resumed;
    const preflight = await preparePreflight(args);
    if (preflight.kind !== "video_animate") throw generationExecutionError("invalid_image_animation_preflight");
    const jobResponse = await fetch("/api/image-animation-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas-animate:${args.sourceNodeId}:${preflight.id}`, config: args.config }),
    });
    const jobPayload = await json<JobResponse>(jobResponse);
    if (!jobResponse.ok && !jobPayload.job) throw generationExecutionError(jobPayload.error || "image_animation_failed", "image_animation_failed");
    return await completeNewJob({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_animate", payload: jobPayload, fallbackError: "image_animation_failed", onStatus: args.onStatus });
  }, "image_animation_failed", args.onStatus);
}
