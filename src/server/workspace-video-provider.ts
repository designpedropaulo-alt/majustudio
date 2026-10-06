import {
  DEFAULT_IMAGE_ANIMATION_CONFIG,
  estimatedImageAnimationCredits,
  providerModelForImageAnimation,
  type ImageAnimationAspectRatio,
  type ImageAnimationModel,
  type ImageAnimationMovement,
  type ImageAnimationResolution,
} from "../shared/image-animation-config";
import {
  DEFAULT_MOTION_VIDEO_CONFIG,
  estimatedMotionCredits,
  type MotionCharacterOrientation,
  type MotionVideoResolution,
} from "../shared/video-generation-config";

export type WorkspaceVideoInput = {
  assetId: string;
  name: string;
  mediaKind: "image" | "video";
  mimeType: string;
  durationSeconds: number | null;
  bytes: Uint8Array;
  publicUrl?: string;
};

export type WorkspaceVideoConfig = {
  model: ImageAnimationModel;
  resolution: ImageAnimationResolution;
  durationSeconds: number;
  movement: ImageAnimationMovement;
  aspectRatio: ImageAnimationAspectRatio;
  motionResolution: MotionVideoResolution;
  characterOrientation: MotionCharacterOrientation;
};

export type WorkspaceVideoSubmission = {
  taskId: string;
  providerKey: "poyo-kling-image-to-video" | "poyo-kling-motion-control";
  providerModel: string;
  estimatedCredits: number;
  generationKind: "video_animate" | "video_replicate";
};

export type WorkspaceVideoOutput = {
  bytes: Uint8Array;
  mimeType: "video/mp4";
  durationSeconds: number | null;
  metadata: Record<string, unknown>;
};

export type WorkspaceVideoPoll =
  | { status: "pending"; actualCredits: number | null }
  | { status: "failed"; errorCode: string; actualCredits: number | null }
  | { status: "succeeded"; output: WorkspaceVideoOutput };

type Env = { POYO_API_KEY?: string; POYO_BASE_URL?: string };
type PoyoFile = string | { file_url?: string };
type SubmitResponse = {
  code?: number;
  message?: string;
  msg?: string;
  error?: string | { message?: string; code?: string | number; details?: unknown };
  error_message?: string;
  data?: { task_id?: string; message?: string; error?: string | { message?: string }; error_message?: string };
  task_id?: string;
};
type TaskData = {
  status?: string;
  files?: PoyoFile[];
  output?: { files?: PoyoFile[] };
  credits_amount?: number;
  error_message?: string;
};
type TaskResponse = { code?: number; data?: TaskData } & TaskData;

const IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const VIDEO_MIME = new Set(["video/mp4", "video/quicktime", "video/x-m4v"]);
const MOTION_IMAGE_MIME = new Set(["image/jpeg", "image/png"]);
const MOTION_VIDEO_MIME = new Set(["video/mp4", "video/quicktime"]);

function providerBase(env: Env) {
  return (env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
}

function providerHeaders(env: Env) {
  const apiKey = env.POYO_API_KEY?.trim();
  if (!apiKey) throw new Error("poyo_not_configured");
  return { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
}

function fileUrl(file: PoyoFile | undefined) {
  return typeof file === "string" ? file : file?.file_url;
}

function providerState(payload: TaskResponse) {
  const data = payload.data ?? payload;
  return {
    status: data.status ?? "",
    files: data.files ?? data.output?.files ?? [],
    actualCredits: typeof data.credits_amount === "number" ? data.credits_amount : null,
    errorMessage: data.error_message,
  };
}

function movementInstruction(movement: ImageAnimationMovement) {
  if (movement === "subtle") return "Keep motion subtle and restrained. Preserve identity, anatomy, clothing, framing and scene continuity.";
  if (movement === "dynamic") return "Use clear energetic but physically plausible motion. Preserve identity, anatomy, clothing and scene continuity.";
  return "Use natural realistic motion with moderate subject and camera movement. Preserve identity, anatomy, clothing and scene continuity.";
}

function looksLikeMp4(bytes: Uint8Array) {
  if (bytes.length < 12) return false;
  return String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === "ftyp";
}

function bytesContainAscii(bytes: Uint8Array, token: string) {
  const needle = Array.from(token, (char) => char.charCodeAt(0));
  outer: for (let index = 0; index <= bytes.length - needle.length; index += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (bytes[index + offset] !== needle[offset]) continue outer;
    }
    return true;
  }
  return false;
}

function mp4CodecHint(bytes: Uint8Array) {
  if (!looksLikeMp4(bytes)) return "not-mp4";
  if (bytesContainAscii(bytes, "hvc1")) return "hvc1";
  if (bytesContainAscii(bytes, "hev1")) return "hev1";
  if (bytesContainAscii(bytes, "avc1")) return "avc1";
  if (bytesContainAscii(bytes, "av01")) return "av01";
  if (bytesContainAscii(bytes, "vp09")) return "vp09";
  return "unknown";
}

function jpegDimensions(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) { offset += 1; continue; }
    const marker = bytes[offset + 1];
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + length + 2 > bytes.length) break;
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return width && height ? { width, height } : null;
    }
    offset += 2 + length;
  }
  return null;
}

function pngDimensions(bytes: Uint8Array) {
  if (bytes.length < 24 || bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width && height ? { width, height } : null;
}

function motionImageDimensions(input: WorkspaceVideoInput) {
  const mimeType = input.mimeType.split(";")[0];
  return mimeType === "image/png" ? pngDimensions(input.bytes) : mimeType === "image/jpeg" ? jpegDimensions(input.bytes) : null;
}

function sanitizedProviderPayload(payload: unknown) {
  try {
    return JSON.stringify(payload)
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .slice(0, 180);
  } catch {
    return "";
  }
}

function inputPublicUrl(input: WorkspaceVideoInput) {
  const mimeType = input.mimeType.split(";")[0];
  const isImage = input.mediaKind === "image";
  const allowed = isImage ? IMAGE_MIME : VIDEO_MIME;
  const max = isImage ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
  if (!allowed.has(mimeType)) throw new Error(`poyo_video_unsupported_${input.mediaKind}_mime`);
  if (!input.bytes.byteLength || input.bytes.byteLength > max) throw new Error(`poyo_video_invalid_${input.mediaKind}_size`);
  if (!input.publicUrl || !input.publicUrl.startsWith("https://")) throw new Error("poyo_video_public_url_missing");
  return input.publicUrl;
}

export async function submitWorkspaceVideo(
  env: Env,
  prompt: string,
  config: WorkspaceVideoConfig,
  inputs: WorkspaceVideoInput[],
): Promise<WorkspaceVideoSubmission> {
  const image = inputs.find((item) => item.mediaKind === "image");
  const video = inputs.find((item) => item.mediaKind === "video");
  if (!image) throw new Error("video_anchor_image_required");

  const imageUrl = inputPublicUrl(image);
  let model: string;
  let input: Record<string, unknown>;
  let providerKey: WorkspaceVideoSubmission["providerKey"];
  let estimatedCredits: number;
  let generationKind: WorkspaceVideoSubmission["generationKind"];

  if (video) {
    const imageMime = image.mimeType.split(";")[0];
    const videoMime = video.mimeType.split(";")[0];
    if (!MOTION_IMAGE_MIME.has(imageMime)) throw new Error("poyo_motion_image_must_be_jpeg_or_png");
    if (!MOTION_VIDEO_MIME.has(videoMime)) throw new Error("poyo_motion_video_must_be_mp4_or_mov");

    const dimensions = motionImageDimensions(image);
    if (!dimensions) throw new Error("poyo_motion_image_dimensions_unknown");
    const imageRatio = dimensions.width / dimensions.height;
    if (dimensions.width < 340 || dimensions.height < 340 || dimensions.width > 3850 || dimensions.height > 3850) {
      throw new Error(`poyo_motion_image_dimensions_out_of_range:${dimensions.width}x${dimensions.height}`);
    }
    if (imageRatio < 0.4 || imageRatio > 2.5) {
      throw new Error(`poyo_motion_image_aspect_ratio_out_of_range:${dimensions.width}x${dimensions.height}`);
    }

    const durationSeconds = video.durationSeconds;
    if (!durationSeconds || durationSeconds < 3) throw new Error("poyo_motion_video_too_short");
    const maxDuration = config.characterOrientation === "image" ? 10 : 30;
    if (durationSeconds > maxDuration) {
      throw new Error(config.characterOrientation === "image"
        ? "poyo_motion_video_too_long_for_image_orientation"
        : "poyo_motion_video_too_long_for_video_orientation");
    }
    const videoUrl = inputPublicUrl(video);
    const resolution = config.motionResolution;
    model = DEFAULT_MOTION_VIDEO_CONFIG.model;
    providerKey = "poyo-kling-motion-control";
    generationKind = "video_replicate";
    estimatedCredits = estimatedMotionCredits(video.durationSeconds ?? config.durationSeconds, resolution);
    input = {
      image_urls: [imageUrl],
      video_urls: [videoUrl],
      resolution,
      character_orientation: config.characterOrientation,
    };
    if (prompt.trim()) input.prompt = prompt.trim().slice(0, 2500);
  } else {
    const resolution = config.resolution;
    const animationModel = config.model;
    model = providerModelForImageAnimation(animationModel);
    providerKey = "poyo-kling-image-to-video";
    generationKind = "video_animate";
    const animationConfig = {
      ...DEFAULT_IMAGE_ANIMATION_CONFIG,
      model: animationModel,
      resolution,
      durationSeconds: config.durationSeconds,
      movement: config.movement,
      aspectRatio: config.aspectRatio,
    };
    estimatedCredits = estimatedImageAnimationCredits(animationConfig);
    const finalPrompt = [
      prompt.trim() || "Animate this still image naturally while preserving the original subject and scene.",
      movementInstruction(config.movement),
    ].join("\n\n");
    const isSeedance = animationModel.startsWith("seedance-");
    input = isSeedance
      ? {
          prompt: finalPrompt.slice(0, 20_000),
          image_urls: [imageUrl],
          duration: config.durationSeconds,
          resolution,
          aspect_ratio: config.aspectRatio,
        }
      : {
          prompt: finalPrompt.slice(0, 2500),
          image_urls: [imageUrl],
          duration: config.durationSeconds,
        };
  }

  const callbackOrigin = new URL(imageUrl).origin;
  const response = await fetch(`${providerBase(env)}/api/generate/submit`, {
    method: "POST",
    headers: providerHeaders(env),
    body: JSON.stringify({
      model,
      callback_url: `${callbackOrigin}/provider-callback/poyo`,
      input,
    }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => ""))
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
    throw new Error(detail
      ? `poyo_video_submit_${response.status}:${detail}`
      : `poyo_video_submit_${response.status}`);
  }
  const payload = await response.json<SubmitResponse>();
  if (payload.code && payload.code >= 400) {
    const nestedError = typeof payload.error === "object" && payload.error
      ? payload.error.message
      : null;
    const nestedDataError = typeof payload.data?.error === "object" && payload.data.error
      ? payload.data.error.message
      : null;
    const detail = [
      payload.error_message,
      typeof payload.error === "string" ? payload.error : nestedError,
      payload.message,
      payload.msg,
      payload.data?.error_message,
      typeof payload.data?.error === "string" ? payload.data.error : nestedDataError,
      payload.data?.message,
    ].find((value) => typeof value === "string" && value.trim())?.trim().replace(/[\r\n\t]+/g, " ").slice(0, 220);
    const diagnostic = video
      ? `model=${model};image=${image.mimeType.split(";")[0]},${image.bytes.byteLength}b;video=${video.mimeType.split(";")[0]},${video.bytes.byteLength}b,${video.durationSeconds ?? "?"}s,codec=${mp4CodecHint(video.bytes)};resolution=${config.motionResolution};orientation=${config.characterOrientation}`
      : `model=${model};image=${image.mimeType.split(";")[0]},${image.bytes.byteLength}b;duration=${config.durationSeconds}s;resolution=${config.resolution}`;
    const providerPayload = sanitizedProviderPayload(payload);
    const message = detail || providerPayload || "no-provider-detail";
    throw new Error(`poyo_video_submit_code_${payload.code}:${message};${diagnostic}`);
  }
  const taskId = payload.data?.task_id ?? payload.task_id;
  if (!taskId) throw new Error("poyo_video_task_id_missing");

  return { taskId, providerKey, providerModel: model, estimatedCredits, generationKind };
}

export async function pollWorkspaceVideo(
  env: Env,
  taskId: string,
  metadata: {
    providerKey: WorkspaceVideoSubmission["providerKey"];
    providerModel: string;
    estimatedCredits: number;
    durationSeconds: number | null;
  },
): Promise<WorkspaceVideoPoll> {
  const response = await fetch(
    `${providerBase(env)}/api/generate/status/${encodeURIComponent(taskId)}`,
    { headers: providerHeaders(env) },
  );
  if (response.status === 404 || response.status === 429 || response.status >= 500) {
    await response.body?.cancel().catch(() => undefined);
    return { status: "pending", actualCredits: null };
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => ""))
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
    return {
      status: "failed",
      errorCode: detail ? `poyo_video_status_${response.status}:${detail}` : `poyo_video_status_${response.status}`,
      actualCredits: null,
    };
  }

  const payload = await response.json<TaskResponse>();
  if (payload.code && payload.code >= 400) {
    return { status: "failed", errorCode: `poyo_video_status_code_${payload.code}`, actualCredits: null };
  }
  const state = providerState(payload);
  if (["failed", "error", "cancelled"].includes(state.status)) {
    const detail = state.errorMessage?.replace(/[\r\n\t]/g, " ").slice(0, 120);
    return {
      status: "failed",
      errorCode: detail ? `poyo_video_task_failed:${detail}` : "poyo_video_task_failed",
      actualCredits: state.actualCredits,
    };
  }
  if (!["finished", "succeeded", "completed"].includes(state.status)) {
    return { status: "pending", actualCredits: state.actualCredits };
  }

  const resultUrl = fileUrl(state.files[0]);
  if (!resultUrl) return { status: "failed", errorCode: "poyo_video_result_url_missing", actualCredits: state.actualCredits };
  const media = await fetch(resultUrl);
  if (!media.ok) return { status: "failed", errorCode: `poyo_video_media_${media.status}`, actualCredits: state.actualCredits };
  const bytes = new Uint8Array(await media.arrayBuffer());
  if (!looksLikeMp4(bytes)) return { status: "failed", errorCode: "poyo_video_invalid_mp4", actualCredits: state.actualCredits };

  return {
    status: "succeeded",
    output: {
      bytes,
      mimeType: "video/mp4",
      durationSeconds: metadata.durationSeconds,
      metadata: {
        providerTaskId: taskId,
        providerKey: metadata.providerKey,
        providerModel: metadata.providerModel,
        estimatedCredits: metadata.estimatedCredits,
        actualCredits: state.actualCredits,
        outputDurationSeconds: metadata.durationSeconds,
      },
    },
  };
}
