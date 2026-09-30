import type { GenerationRequest, MotionTransferProvider, ProviderMotionTransferInputs, VideoProviderOutput } from "../shared/generation-execution";
import { DEFAULT_MOTION_VIDEO_CONFIG, estimatedMotionCredits } from "../shared/video-generation-config";
import { extractIsoDurationSeconds, looksLikeIsoBaseMedia } from "./iso-media";

export type PoyoMotionProviderEnv = { POYO_API_KEY?: string; POYO_BASE_URL?: string };
type PoyoFile = string | { file_url?: string; file_type?: string; content_type?: string };
type SubmitResponse = { code?: number; data?: { task_id?: string }; task_id?: string; error?: { message?: string } };
type TaskData = { status?: string; files?: PoyoFile[]; output?: { files?: PoyoFile[] }; credits_amount?: number; error_message?: string };
type TaskResponse = { code?: number; data?: TaskData; status?: string; files?: PoyoFile[]; output?: { files?: PoyoFile[] }; credits_amount?: number; error_message?: string; error?: { message?: string } };
type UploadResponse = { success?: boolean; data?: { file_url?: string; download_url?: string }; error?: { message?: string } };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const STATUS_POLL_INTERVAL_MS = 10_000;
const RETRYABLE_STATUS_HTTP = new Set([429, 500, 502, 503, 504]);
const EARLY_NOT_FOUND_RETRIES = 3;
const SUPPORTED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const SUPPORTED_VIDEO_MIME = new Set(["video/mp4", "video/quicktime", "video/x-m4v"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

function taskState(payload: TaskResponse) {
  const data = payload.data ?? payload;
  return {
    status: data.status ?? "",
    files: data.files ?? data.output?.files ?? [],
    creditsAmount: typeof data.credits_amount === "number" ? data.credits_amount : null,
    errorMessage: data.error_message,
  };
}

function fileUrl(file: PoyoFile | undefined) {
  if (typeof file === "string") return file;
  return typeof file?.file_url === "string" ? file.file_url : undefined;
}

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

async function uploadMedia(base: string, headers: HeadersInit, bytes: Uint8Array, mimeType: string, kind: "image" | "video") {
  const allowed = kind === "image" ? SUPPORTED_IMAGE_MIME : SUPPORTED_VIDEO_MIME;
  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (!allowed.has(mimeType)) throw new Error(`poyo_motion_unsupported_${kind}_mime`);
  if (!bytes.byteLength || bytes.byteLength > max) throw new Error(`poyo_motion_invalid_${kind}_size`);
  const response = await fetch(`${base}/api/common/upload/base64`, {
    method: "POST",
    headers,
    body: JSON.stringify({ base64_data: `data:${mimeType};base64,${base64(bytes)}` }),
  });
  if (response.status === 429) throw new Error(`poyo_motion_${kind}_upload_rate_limited`);
  if (!response.ok) throw new Error(`poyo_motion_${kind}_upload_${response.status}`);
  const payload = await response.json<UploadResponse>();
  const url = payload.data?.file_url ?? payload.data?.download_url;
  if (!payload.success || typeof url !== "string" || !url.startsWith("https://")) throw new Error(`poyo_motion_${kind}_upload_invalid_response`);
  return url;
}

export class PoyoKlingMotionTransferProvider implements MotionTransferProvider {
  readonly key = "poyo-kling-3.0-motion-control";
  readonly capabilities = ["video.motionTransfer", "identity.reference"] as const;

  constructor(private readonly env: PoyoMotionProviderEnv) {}

  async generate(request: GenerationRequest, inputs: ProviderMotionTransferInputs): Promise<VideoProviderOutput> {
    if (request.kind !== "video_replicate") throw new Error("poyo_motion_unsupported_kind");
    const apiKey = this.env.POYO_API_KEY?.trim();
    if (!apiKey) throw new Error("poyo_not_configured");
    const config = request.videoGenerationConfig ?? request.preflight.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG;
    const base = (this.env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
    const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };

    const imageUrl = await uploadMedia(base, headers, inputs.anchor.bytes, inputs.anchor.mimeType.split(";")[0], "image");
    const videoUrl = await uploadMedia(base, headers, inputs.sourceVideo.bytes, inputs.sourceVideo.mimeType.split(";")[0], "video");
    const input: Record<string, unknown> = {
      image_urls: [imageUrl],
      video_urls: [videoUrl],
      resolution: config.resolution,
      character_orientation: config.characterOrientation,
    };
    // Motion Transfer is intentionally reference-driven. The connected video is the motion authority.
    // We keep the Canvas prompt for audit/history, but do not forward creative text to the provider,
    // because prompt guidance can introduce gestures or actions that are not present in the source clip.

    const submit = await fetch(`${base}/api/generate/submit`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: config.model, input }),
    });
    if (!submit.ok) throw new Error(`poyo_motion_submit_${submit.status}`);
    const submitted = await submit.json<SubmitResponse>();
    if (submitted.code && submitted.code >= 400) throw new Error(`poyo_motion_submit_code_${submitted.code}`);
    const taskId = submitted.data?.task_id ?? submitted.task_id;
    if (!taskId) throw new Error("poyo_motion_task_id_missing");

    let resultUrl: string | undefined;
    let actualCredits: number | null = null;
    for (let attempt = 0; attempt < 180; attempt++) {
      await sleep(STATUS_POLL_INTERVAL_MS);
      const response = await fetch(`${base}/api/generate/status/${encodeURIComponent(taskId)}`, { headers });
      if (RETRYABLE_STATUS_HTTP.has(response.status)) {
        await response.body?.cancel().catch(() => {});
        continue;
      }
      if (response.status === 404 && attempt < EARLY_NOT_FOUND_RETRIES) {
        await response.body?.cancel().catch(() => {});
        continue;
      }
      if (!response.ok) throw new Error(`poyo_motion_status_${response.status}`);
      const payload = await response.json<TaskResponse>();
      if (payload.code && payload.code >= 400) throw new Error(`poyo_motion_status_code_${payload.code}`);
      const state = taskState(payload);
      if (state.creditsAmount !== null) actualCredits = state.creditsAmount;
      if (["failed", "error", "cancelled"].includes(state.status)) {
        const diagnostic = state.errorMessage?.replace(/[\r\n\t]/g, " ").slice(0, 160);
        throw new Error(diagnostic ? `poyo_motion_task_failed:${diagnostic}` : "poyo_motion_task_failed");
      }
      if (["finished", "succeeded", "completed"].includes(state.status)) {
        resultUrl = fileUrl(state.files[0]);
        if (resultUrl) break;
        throw new Error("poyo_motion_result_url_missing");
      }
    }
    if (!resultUrl) throw new Error("poyo_motion_timeout");

    const media = await fetch(resultUrl);
    if (!media.ok) throw new Error(`poyo_motion_media_${media.status}`);
    const bytes = new Uint8Array(await media.arrayBuffer());
    if (!bytes.byteLength || !looksLikeIsoBaseMedia(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))) {
      throw new Error("poyo_motion_invalid_video");
    }
    const durationSeconds = extractIsoDurationSeconds(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    return {
      bytes,
      mimeType: "video/mp4",
      durationSeconds,
      metadata: {
        providerTaskId: taskId,
        providerModel: config.model,
        resolution: config.resolution,
        characterOrientation: config.characterOrientation,
        estimatedCredits: estimatedMotionCredits(inputs.sourceVideo.durationSeconds ?? 0, config.resolution),
        actualCredits,
        sourceDurationSeconds: inputs.sourceVideo.durationSeconds,
        outputDurationSeconds: durationSeconds,
        transientProviderUrl: true,
        motionAuthority: "reference_video",
        creativePromptForwarded: false,
      },
    };
  }
}
