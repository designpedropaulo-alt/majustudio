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
  error?: string;
  error_message?: string;
  data?: { task_id?: string; message?: string; error?: string; error_message?: string };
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
    const detail = [
      payload.error_message,
      payload.error,
      payload.message,
      payload.msg,
      payload.data?.error_message,
      payload.data?.error,
      payload.data?.message,
    ].find((value) => typeof value === "string" && value.trim())?.trim().replace(/[\r\n\t]+/g, " ").slice(0, 220);
    throw new Error(detail ? `poyo_video_submit_code_${payload.code}:${detail}` : `poyo_video_submit_code_${payload.code}`);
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
