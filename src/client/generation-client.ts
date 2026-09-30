import { parseCanvasBoard, type CanvasBoard } from "../shared/canvas";
import type { ImageAnimationConfig } from "../shared/image-animation-config";
import type { GenerationPreflightSnapshot } from "../shared/generation";
import type { GenerationJob, GenerationResult } from "../shared/generation-execution";

type PreflightResponse = { preflight?: GenerationPreflightSnapshot; error?: string };
type JobResponse = { job?: GenerationJob; result?: GenerationResult | null; error?: string };
type ActiveGenerationKind = "image" | "video_replicate" | "video_animate";
type ActiveGeneration = { jobId: string; projectId: string; sourceNodeId: string; kind: ActiveGenerationKind; startedAt: string };
export type GenerationExecutionStatus = {
  status: "preparing" | "queued" | "running" | "succeeded" | "failed";
  progress: number;
  stage: string;
  jobId?: string;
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

function emitJobStatus(job: GenerationJob, onStatus?: StatusListener) {
  if (!onStatus) return;
  if (job.status === "queued") onStatus({ status: "queued", progress: 25, stage: "Na fila", jobId: job.id });
  else if (job.status === "running") onStatus({ status: "running", progress: 65, stage: "Gerando", jobId: job.id });
  else if (job.status === "succeeded") onStatus({ status: "succeeded", progress: 100, stage: "Concluído", jobId: job.id });
  else if (job.status === "failed") onStatus({ status: "failed", progress: 100, stage: "Erro na geração", jobId: job.id });
}

async function fetchJob(jobId: string): Promise<JobResponse> {
  const response = await fetch(`/api/generation-jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
  const payload = await json<JobResponse>(response);
  if (!response.ok && !payload.job) throw new Error(payload.error || "generation_status_failed");
  return payload;
}

async function waitForTerminalJob(initial: JobResponse, fallbackError: string, onStatus?: StatusListener): Promise<{ job: GenerationJob; result: GenerationResult }> {
  if (!initial.job) throw new Error(initial.error || fallbackError);
  let payload = initial;
  const deadline = Date.now() + JOB_POLL_TIMEOUT_MS;

  while (true) {
    const job = payload.job;
    if (!job) throw new Error(payload.error || fallbackError);
    emitJobStatus(job, onStatus);
    if (job.status === "failed") throw new Error(job.errorCode || payload.error || fallbackError);
    if (job.status === "succeeded") {
      if (!payload.result) throw new Error(`${fallbackError}_result_missing`);
      return { job, result: payload.result };
    }
    if (job.status !== "queued" && job.status !== "running") throw new Error(payload.error || fallbackError);
    if (Date.now() >= deadline) throw new Error(`${fallbackError}_timeout`);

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
    emitJobStatus(payload.job, args.onStatus);
    clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind);
    return null;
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

export async function executeCanvasImageGeneration(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  args.onStatus?.({ status: "preparing", progress: 10, stage: "Preparando" });
  try {
    const resumed = await resumeActiveGeneration({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "image", fallbackError: "generation_failed", onStatus: args.onStatus });
    if (resumed) return resumed;

    const preflight = await preparePreflight(args);
    const jobResponse = await fetch("/api/generation-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas:${args.sourceNodeId}:${preflight.id}` }),
    });
    const jobPayload = await json<JobResponse>(jobResponse);
    if (!jobResponse.ok && !jobPayload.job) throw new Error(jobPayload.error || "generation_failed");
    return await completeNewJob({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "image", payload: jobPayload, fallbackError: "generation_failed", onStatus: args.onStatus });
  } catch (error) {
    args.onStatus?.({ status: "failed", progress: 100, stage: "Erro na geração" });
    throw error;
  }
}

export async function executeCanvasVideoReplication(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  args.onStatus?.({ status: "preparing", progress: 10, stage: "Preparando" });
  try {
    const resumed = await resumeActiveGeneration({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_replicate", fallbackError: "motion_transfer_failed", onStatus: args.onStatus });
    if (resumed) return resumed;

    const preflight = await preparePreflight(args);
    if (preflight.kind !== "video_replicate") throw new Error("invalid_motion_transfer_preflight");
    const jobResponse = await fetch("/api/video-generation-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preflightId: preflight.id, idempotencyKey: `canvas-motion:${args.sourceNodeId}:${preflight.id}` }),
    });
    const jobPayload = await json<JobResponse>(jobResponse);
    if (!jobResponse.ok && !jobPayload.job) throw new Error(jobPayload.error || "motion_transfer_failed");
    return await completeNewJob({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_replicate", payload: jobPayload, fallbackError: "motion_transfer_failed", onStatus: args.onStatus });
  } catch (error) {
    args.onStatus?.({ status: "failed", progress: 100, stage: "Erro na geração" });
    throw error;
  }
}

export async function executeCanvasImageAnimation(args: {
  projectId: string;
  sourceNodeId: string;
  board: CanvasBoard;
  config: ImageAnimationConfig;
  onStatus?: StatusListener;
}): Promise<{ board: CanvasBoard; job: GenerationJob; result: GenerationResult }> {
  args.onStatus?.({ status: "preparing", progress: 10, stage: "Preparando" });
  try {
    const resumed = await resumeActiveGeneration({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_animate", fallbackError: "image_animation_failed", onStatus: args.onStatus });
    if (resumed) return resumed;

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
    if (!jobResponse.ok && !jobPayload.job) throw new Error(jobPayload.error || "image_animation_failed");
    return await completeNewJob({ projectId: args.projectId, sourceNodeId: args.sourceNodeId, kind: "video_animate", payload: jobPayload, fallbackError: "image_animation_failed", onStatus: args.onStatus });
  } catch (error) {
    args.onStatus?.({ status: "failed", progress: 100, stage: "Erro na geração" });
    throw error;
  }
}
