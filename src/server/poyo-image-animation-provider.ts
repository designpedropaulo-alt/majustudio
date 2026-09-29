import { extractIsoDurationSeconds, looksLikeIsoBaseMedia } from "./iso-media";

export type ImageAnimationResolution = "720p" | "1080p";
export type ImageAnimationMovement = "subtle" | "natural" | "dynamic";
export type ImageAnimationConfig = {
  model: "kling-3.0-turbo/standard" | "kling-3.0-turbo/pro";
  resolution: ImageAnimationResolution;
  durationSeconds: number;
  movement: ImageAnimationMovement;
};

export type ImageAnimationInput = {
  bytes: Uint8Array;
  mimeType: string;
  name: string;
};

export type ImageAnimationOutput = {
  bytes: Uint8Array;
  mimeType: "video/mp4";
  durationSeconds: number | null;
  metadata: Record<string, unknown>;
};

export type PoyoImageAnimationEnv = { POYO_API_KEY?: string; POYO_BASE_URL?: string };
type PoyoFile = string | { file_url?: string };
type SubmitResponse = { code?: number; data?: { task_id?: string }; task_id?: string };
type TaskData = { status?: string; files?: PoyoFile[]; output?: { files?: PoyoFile[] }; credits_amount?: number; error_message?: string };
type TaskResponse = { code?: number; data?: TaskData; status?: string; files?: PoyoFile[]; output?: { files?: PoyoFile[] }; credits_amount?: number; error_message?: string };
type UploadResponse = { success?: boolean; data?: { file_url?: string; download_url?: string } };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const STATUS_POLL_INTERVAL_MS = 10_000;
const RETRYABLE_STATUS_HTTP = new Set([429, 500, 502, 503, 504]);
const SUPPORTED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function estimatedImageAnimationCredits(config: Pick<ImageAnimationConfig, "resolution" | "durationSeconds">) {
  const rate = config.resolution === "1080p" ? 22 : 17;
  return Math.max(0, config.durationSeconds) * rate;
}

export function parseImageAnimationConfig(value: unknown): ImageAnimationConfig | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const resolution = raw.resolution === "1080p" ? "1080p" : raw.resolution === "720p" ? "720p" : null;
  const expectedModel = resolution === "1080p" ? "kling-3.0-turbo/pro" : resolution === "720p" ? "kling-3.0-turbo/standard" : null;
  const durationSeconds = typeof raw.durationSeconds === "number" ? Math.round(raw.durationSeconds) : NaN;
  const movement = raw.movement === "subtle" || raw.movement === "natural" || raw.movement === "dynamic" ? raw.movement : null;
  if (!resolution || !expectedModel || raw.model !== expectedModel || !Number.isFinite(durationSeconds) || durationSeconds < 3 || durationSeconds > 15 || !movement) return null;
  return { model: expectedModel, resolution, durationSeconds, movement };
}

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function fileUrl(file: PoyoFile | undefined) {
  if (typeof file === "string") return file;
  return typeof file?.file_url === "string" ? file.file_url : undefined;
}

function state(payload: TaskResponse) {
  const data = payload.data ?? payload;
  return {
    status: data.status ?? "",
    files: data.files ?? data.output?.files ?? [],
    actualCredits: typeof data.credits_amount === "number" ? data.credits_amount : null,
    errorMessage: data.error_message,
  };
}

async function uploadImage(base: string, headers: HeadersInit, image: ImageAnimationInput) {
  const mimeType = image.mimeType.split(";")[0];
  if (!SUPPORTED_IMAGE_MIME.has(mimeType)) throw new Error("poyo_animation_unsupported_image_mime");
  if (!image.bytes.byteLength || image.bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("poyo_animation_invalid_image_size");
  const response = await fetch(`${base}/api/common/upload/base64`, {
    method: "POST",
    headers,
    body: JSON.stringify({ base64_data: `data:${mimeType};base64,${base64(image.bytes)}` }),
  });
  if (!response.ok) throw new Error(`poyo_animation_image_upload_${response.status}`);
  const payload = await response.json<UploadResponse>();
  const url = payload.data?.file_url ?? payload.data?.download_url;
  if (!payload.success || typeof url !== "string" || !url.startsWith("https://")) throw new Error("poyo_animation_image_upload_invalid_response");
  return url;
}

function movementInstruction(movement: ImageAnimationMovement) {
  if (movement === "subtle") return "Keep motion subtle and restrained: small natural head, hair, clothing and camera movement; preserve the first-frame composition closely.";
  if (movement === "dynamic") return "Use clear, energetic but physically plausible subject and camera movement while preserving identity, anatomy and scene continuity.";
  return "Use natural, realistic motion with moderate subject and camera movement; preserve identity, anatomy, clothing and scene continuity.";
}

export class PoyoKlingImageAnimationProvider {
  readonly key = "poyo-kling-3.0-turbo-image-to-video";

  constructor(private readonly env: PoyoImageAnimationEnv) {}

  async generate(prompt: string, image: ImageAnimationInput, config: ImageAnimationConfig): Promise<ImageAnimationOutput> {
    const apiKey = this.env.POYO_API_KEY?.trim();
    if (!apiKey) throw new Error("poyo_not_configured");
    const base = (this.env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
    const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
    const imageUrl = await uploadImage(base, headers, image);
    const finalPrompt = [prompt.trim() || "Animate this still image naturally while preserving the original subject and scene.", movementInstruction(config.movement)].join("\n\n").slice(0, 2500);

    const submit = await fetch(`${base}/api/generate/submit`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: config.model,
        input: {
          prompt: finalPrompt,
          image_urls: [imageUrl],
          duration: config.durationSeconds,
        },
      }),
    });
    if (!submit.ok) throw new Error(`poyo_animation_submit_${submit.status}`);
    const submitted = await submit.json<SubmitResponse>();
    if (submitted.code && submitted.code >= 400) throw new Error(`poyo_animation_submit_code_${submitted.code}`);
    const taskId = submitted.data?.task_id ?? submitted.task_id;
    if (!taskId) throw new Error("poyo_animation_task_id_missing");

    let resultUrl: string | undefined;
    let actualCredits: number | null = null;
    for (let attempt = 0; attempt < 180; attempt++) {
      await sleep(STATUS_POLL_INTERVAL_MS);
      const response = await fetch(`${base}/api/generate/status/${encodeURIComponent(taskId)}`, { headers });
      if (RETRYABLE_STATUS_HTTP.has(response.status) || (response.status === 404 && attempt < 3)) {
        await response.body?.cancel().catch(() => {});
        continue;
      }
      if (!response.ok) throw new Error(`poyo_animation_status_${response.status}`);
      const payload = await response.json<TaskResponse>();
      if (payload.code && payload.code >= 400) throw new Error(`poyo_animation_status_code_${payload.code}`);
      const current = state(payload);
      if (current.actualCredits !== null) actualCredits = current.actualCredits;
      if (["failed", "error", "cancelled"].includes(current.status)) {
        const diagnostic = current.errorMessage?.replace(/[\r\n\t]/g, " ").slice(0, 160);
        throw new Error(diagnostic ? `poyo_animation_task_failed:${diagnostic}` : "poyo_animation_task_failed");
      }
      if (["finished", "succeeded", "completed"].includes(current.status)) {
        resultUrl = fileUrl(current.files[0]);
        if (!resultUrl) throw new Error("poyo_animation_result_url_missing");
        break;
      }
    }
    if (!resultUrl) throw new Error("poyo_animation_timeout");

    const media = await fetch(resultUrl);
    if (!media.ok) throw new Error(`poyo_animation_media_${media.status}`);
    const bytes = new Uint8Array(await media.arrayBuffer());
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    if (!bytes.byteLength || !looksLikeIsoBaseMedia(buffer)) throw new Error("poyo_animation_invalid_video");
    const durationSeconds = extractIsoDurationSeconds(buffer);
    return {
      bytes,
      mimeType: "video/mp4",
      durationSeconds,
      metadata: {
        providerTaskId: taskId,
        providerModel: config.model,
        resolution: config.resolution,
        requestedDurationSeconds: config.durationSeconds,
        movement: config.movement,
        estimatedCredits: estimatedImageAnimationCredits(config),
        actualCredits,
        outputDurationSeconds: durationSeconds,
        transientProviderUrl: true,
      },
    };
  }
}
