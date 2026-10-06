import { estimatedImageCredits, type ImageGenerationConfig } from "../shared/image-generation-config";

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
const RETRYABLE_STATUS_HTTP = new Set([429, 500, 502, 503, 504]);
const POLL_INTERVAL_MS = 10_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function uploadReference(base: string, headers: HeadersInit, reference: WorkspaceImageReference) {
  if (!SUPPORTED_REFERENCE_MIME.has(reference.mimeType)) throw new Error("poyo_unsupported_reference_mime");
  if (!reference.bytes.byteLength || reference.bytes.byteLength > MAX_REFERENCE_BYTES) throw new Error("poyo_invalid_reference_size");
  const response = await fetch(`${base}/api/common/upload/base64`, {
    method: "POST",
    headers,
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

export async function generateWorkspaceImage(
  env: Env,
  prompt: string,
  config: ImageGenerationConfig,
  references: WorkspaceImageReference[],
): Promise<WorkspaceImageOutput> {
  const apiKey = env.POYO_API_KEY?.trim();
  if (!apiKey) throw new Error("poyo_not_configured");
  const base = (env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };

  const referenceUrls: string[] = [];
  for (const reference of references) {
    referenceUrls.push(await uploadReference(base, headers, reference));
  }

  const input: Record<string, unknown> = {
    prompt,
    quality: config.quality,
    size: config.aspectRatio,
    resolution: config.resolution,
    output_format: "png",
  };
  if (referenceUrls.length) input.image_urls = referenceUrls;

  const submit = await fetch(`${base}/api/generate/submit`, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: config.model, input }),
  });
  if (!submit.ok) throw new Error(`poyo_submit_${submit.status}`);
  const submitted = await submit.json<SubmitResponse>();
  if (submitted.code && submitted.code >= 400) throw new Error(`poyo_submit_code_${submitted.code}`);
  const taskId = submitted.data?.task_id ?? submitted.task_id;
  if (!taskId) throw new Error("poyo_task_id_missing");

  let resultUrl: string | undefined;
  let actualCredits: number | null = null;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);
    const response = await fetch(`${base}/api/generate/status/${encodeURIComponent(taskId)}`, { headers });
    if (RETRYABLE_STATUS_HTTP.has(response.status) || (response.status === 404 && attempt < 3)) {
      await response.body?.cancel().catch(() => undefined);
      continue;
    }
    if (!response.ok) throw new Error(`poyo_status_${response.status}`);
    const payload = await response.json<TaskResponse>();
    if (payload.code && payload.code >= 400) throw new Error(`poyo_status_code_${payload.code}`);
    const state = stateFrom(payload);
    if (state.credits !== null) actualCredits = state.credits;
    if (["failed", "error", "cancelled"].includes(state.status)) {
      const detail = state.errorMessage?.replace(/[\r\n\t]/g, " ").slice(0, 120);
      throw new Error(detail ? `poyo_task_failed:${detail}` : "poyo_task_failed");
    }
    if (["finished", "succeeded", "completed"].includes(state.status)) {
      resultUrl = fileUrl(state.files[0]);
      if (!resultUrl) throw new Error("poyo_result_url_missing");
      break;
    }
  }
  if (!resultUrl) throw new Error("poyo_timeout");

  const media = await fetch(resultUrl);
  if (!media.ok) throw new Error(`poyo_media_${media.status}`);
  const bytes = new Uint8Array(await media.arrayBuffer());
  const mimeType = media.headers.get("content-type")?.split(";")[0] ?? "";
  if (mimeType !== "image/png") throw new Error("poyo_unexpected_media_type");
  const { width, height } = pngDimensions(bytes);

  return {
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
      actualCredits,
      referenceCount: referenceUrls.length,
    },
  };
}
