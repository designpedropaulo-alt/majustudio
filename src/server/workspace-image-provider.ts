import { estimatedImageCredits, imageModelSupportsQuality, type ImageGenerationConfig } from "../shared/image-generation-config";

export type WorkspaceImageReference = {
  assetId: string;
  name: string;
  role: string;
  mimeType: string;
  bytes: Uint8Array;
};

export type WorkspaceImageOutput = {
  bytes: Uint8Array;
  mimeType: "image/png";
  width: number;
  height: number;
  metadata: Record<string, unknown>;
};

export type WorkspaceImagePoll =
  | { status: "pending"; actualCredits: number | null }
  | { status: "failed"; errorCode: string; actualCredits: number | null }
  | { status: "succeeded"; output: WorkspaceImageOutput };

type Env = { POYO_API_KEY?: string; POYO_BASE_URL?: string };
type PoyoFile = string | { file_url?: string };
type SubmitResponse = { code?: number; data?: { task_id?: string }; task_id?: string };
type TaskData = {
  status?: string;
  files?: PoyoFile[];
  output?: { files?: PoyoFile[] };
  credits_amount?: number;
  error_message?: string;
};
type TaskResponse = { code?: number; data?: TaskData } & TaskData;
type UploadResponse = { success?: boolean; data?: { file_url?: string; download_url?: string } };

const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_REFERENCE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function providerBase(env: Env) {
  return (env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
}

function providerHeaders(env: Env) {
  const apiKey = env.POYO_API_KEY?.trim();
  if (!apiKey) throw new Error("poyo_not_configured");
  return { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
}

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + 0x8000)));
  }
  return btoa(binary);
}

function pngDimensions(bytes: Uint8Array) {
  if (bytes.length < 24 || bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) {
    throw new Error("poyo_invalid_png");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height) throw new Error("poyo_invalid_dimensions");
  return { width, height };
}

function stateFrom(payload: TaskResponse) {
  const data = payload.data ?? payload;
  return {
    status: data.status ?? "",
    files: data.files ?? data.output?.files ?? [],
    credits: typeof data.credits_amount === "number" ? data.credits_amount : null,
    errorMessage: data.error_message,
  };
}

function fileUrl(file: PoyoFile | undefined) {
  return typeof file === "string" ? file : file?.file_url;
}

function providerImageModel(config: ImageGenerationConfig, hasReferences: boolean) {
  if (config.model === "nano-banana-pro") return hasReferences ? "nano-banana-pro-edit" : "nano-banana-pro";
  if (config.model === "flux-2-pro") return hasReferences ? "flux-2-pro-edit" : "flux-2-pro";
  return config.model;
}

function maxReferences(config: ImageGenerationConfig) {
  if (config.model === "nano-banana-pro") return 14;
  if (config.model === "flux-2-pro") return 8;
  return 16;
}

async function uploadReference(env: Env, reference: WorkspaceImageReference) {
  if (!SUPPORTED_REFERENCE_MIME.has(reference.mimeType)) throw new Error("poyo_unsupported_reference_mime");
  if (!reference.bytes.byteLength || reference.bytes.byteLength > MAX_REFERENCE_BYTES) throw new Error("poyo_invalid_reference_size");
  const response = await fetch(`${providerBase(env)}/api/common/upload/base64`, {
    method: "POST",
    headers: providerHeaders(env),
    body: JSON.stringify({
      base64_data: `data:${reference.mimeType};base64,${base64(reference.bytes)}`,
    }),
  });
  if (!response.ok) throw new Error(`poyo_reference_upload_${response.status}`);
  const payload = await response.json<UploadResponse>();
  const url = payload.data?.file_url ?? payload.data?.download_url;
  if (!payload.success || typeof url !== "string" || !url.startsWith("https://")) {
    throw new Error("poyo_reference_upload_invalid_response");
  }
  return url;
}

export async function prepareWorkspaceImageReferences(env: Env, references: WorkspaceImageReference[]) {
  const urls: string[] = [];
  for (const reference of references) urls.push(await uploadReference(env, reference));
  return urls;
}

export async function submitWorkspaceImage(
  env: Env,
  prompt: string,
  config: ImageGenerationConfig,
  referenceUrls: string[],
) {
  if (referenceUrls.length > maxReferences(config)) throw new Error("poyo_too_many_image_references");

  const model = providerImageModel(config, referenceUrls.length > 0);
  const input: Record<string, unknown> = {
    prompt,
    size: config.aspectRatio,
    resolution: config.resolution,
  };
  if (imageModelSupportsQuality(config.model)) input.quality = config.quality;
  if (config.model === "nano-banana-pro" || imageModelSupportsQuality(config.model)) input.output_format = "png";
  if (referenceUrls.length) input.image_urls = referenceUrls;

  const response = await fetch(`${providerBase(env)}/api/generate/submit`, {
    method: "POST",
    headers: providerHeaders(env),
    body: JSON.stringify({ model, input }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => ""))
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
    throw new Error(detail ? `poyo_submit_${response.status}:${detail}` : `poyo_submit_${response.status}`);
  }
  const payload = await response.json<SubmitResponse>();
  if (payload.code && payload.code >= 400) throw new Error(`poyo_submit_code_${payload.code}`);
  const taskId = payload.data?.task_id ?? payload.task_id;
  if (!taskId) throw new Error("poyo_task_id_missing");
  return { taskId, providerModel: model, estimatedCredits: estimatedImageCredits(config) };
}

export async function pollWorkspaceImage(
  env: Env,
  taskId: string,
  config: ImageGenerationConfig,
): Promise<WorkspaceImagePoll> {
  const response = await fetch(
    `${providerBase(env)}/api/generate/status/${encodeURIComponent(taskId)}`,
    { headers: providerHeaders(env) },
  );
  if (response.status === 404 || response.status === 429 || response.status >= 500) {
    await response.body?.cancel().catch(() => undefined);
    return { status: "pending", actualCredits: null };
  }
  if (!response.ok) return { status: "failed", errorCode: `poyo_status_${response.status}`, actualCredits: null };

  const payload = await response.json<TaskResponse>();
  if (payload.code && payload.code >= 400) {
    return { status: "failed", errorCode: `poyo_status_code_${payload.code}`, actualCredits: null };
  }
  const state = stateFrom(payload);
  if (["failed", "error", "cancelled"].includes(state.status)) {
    const detail = state.errorMessage?.replace(/[\r\n\t]/g, " ").slice(0, 120);
    return {
      status: "failed",
      errorCode: detail ? `poyo_task_failed:${detail}` : "poyo_task_failed",
      actualCredits: state.credits,
    };
  }
  if (!["finished", "succeeded", "completed"].includes(state.status)) {
    return { status: "pending", actualCredits: state.credits };
  }

  const resultUrl = fileUrl(state.files[0]);
  if (!resultUrl) return { status: "failed", errorCode: "poyo_result_url_missing", actualCredits: state.credits };
  const media = await fetch(resultUrl);
  if (!media.ok) return { status: "failed", errorCode: `poyo_media_${media.status}`, actualCredits: state.credits };
  const bytes = new Uint8Array(await media.arrayBuffer());
  const mimeType = media.headers.get("content-type")?.split(";")[0] ?? "";
  if (mimeType !== "image/png") return { status: "failed", errorCode: "poyo_unexpected_media_type", actualCredits: state.credits };
  const { width, height } = pngDimensions(bytes);

  return {
    status: "succeeded",
    output: {
      bytes,
      mimeType: "image/png",
      width,
      height,
      metadata: {
        providerTaskId: taskId,
        providerModel: config.model,
        quality: config.quality,
        resolution: config.resolution,
        aspectRatio: config.aspectRatio,
        estimatedCredits: estimatedImageCredits(config),
        actualCredits: state.credits,
        referenceCount: state.files.length,
      },
    },
  };
}
