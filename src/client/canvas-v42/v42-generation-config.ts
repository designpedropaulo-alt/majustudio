import {
  DEFAULT_IMAGE_GENERATION_CONFIG,
  IMAGE_ASPECT_RATIOS,
  IMAGE_MODELS,
  IMAGE_QUALITIES,
  IMAGE_RESOLUTIONS,
  estimatedImageCredits,
  type ImageAspectRatio,
  type ImageGenerationConfig,
  type ImageModel,
  type ImageQuality,
  type ImageResolution,
} from "../../shared/image-generation-config";
import {
  DEFAULT_IMAGE_ANIMATION_CONFIG,
  IMAGE_ANIMATION_ASPECT_RATIOS,
  IMAGE_ANIMATION_MODELS,
  defaultAnimationResolution,
  estimatedImageAnimationCredits,
  maxAnimationDuration,
  supportedAnimationResolutions,
  type ImageAnimationAspectRatio,
  type ImageAnimationConfig,
  type ImageAnimationModel,
  type ImageAnimationMovement,
  type ImageAnimationResolution,
} from "../../shared/image-animation-config";
import {
  DEFAULT_MOTION_VIDEO_CONFIG,
  estimatedMotionCredits,
  type MotionCharacterOrientation,
  type MotionVideoGenerationConfig,
  type MotionVideoResolution,
} from "../../shared/video-generation-config";

type RawConfig = Record<string, unknown> | null | undefined;

export const V42_DEFAULT_IMAGE_CONFIG: ImageGenerationConfig = {
  ...DEFAULT_IMAGE_GENERATION_CONFIG,
  resolution: "2K",
  aspectRatio: "4:5",
};

function text(raw: RawConfig, ...keys: string[]) {
  if (!raw) return "";
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function numeric(raw: RawConfig, ...keys: string[]) {
  if (!raw) return null;
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const parsed = Number.parseFloat(value.replace(",", "."));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

export function v42GenerationCount(raw: RawConfig) {
  const value = Math.round(numeric(raw, "count", "quantity") ?? 1);
  return Math.max(1, Math.min(4, value)) as 1 | 2 | 3 | 4;
}

export function coerceV42ImageConfig(raw: RawConfig): ImageGenerationConfig {
  const modelCandidate = text(raw, "model") as ImageModel;
  const qualityCandidate = text(raw, "quality") as ImageQuality;
  const resolutionCandidate = text(raw, "resolution", "res", "imageRes").toUpperCase() as ImageResolution;
  const aspectCandidate = text(raw, "aspectRatio", "ratio", "imageRatio") as ImageAspectRatio;

  const model = IMAGE_MODELS.includes(modelCandidate) ? modelCandidate : V42_DEFAULT_IMAGE_CONFIG.model;
  const quality = IMAGE_QUALITIES.includes(qualityCandidate) ? qualityCandidate : V42_DEFAULT_IMAGE_CONFIG.quality;
  const resolution = IMAGE_RESOLUTIONS.includes(resolutionCandidate) ? resolutionCandidate : V42_DEFAULT_IMAGE_CONFIG.resolution;
  const requestedAspect = IMAGE_ASPECT_RATIOS.includes(aspectCandidate) ? aspectCandidate : V42_DEFAULT_IMAGE_CONFIG.aspectRatio;
  const aspectRatio = requestedAspect === "auto" && resolution !== "1K" ? V42_DEFAULT_IMAGE_CONFIG.aspectRatio : requestedAspect;

  return { model, quality, resolution, aspectRatio };
}

export function estimateV42ImageCredits(raw: RawConfig) {
  return estimatedImageCredits(coerceV42ImageConfig(raw)) * v42GenerationCount(raw);
}

export function coerceV42MotionConfig(raw: RawConfig): MotionVideoGenerationConfig {
  const resolutionCandidate = text(raw, "resolution", "res", "videoRes").toLowerCase() as MotionVideoResolution;
  const orientationCandidate = text(raw, "characterOrientation", "orientation") as MotionCharacterOrientation;
  return {
    model: DEFAULT_MOTION_VIDEO_CONFIG.model,
    resolution: resolutionCandidate === "1080p" || resolutionCandidate === "720p"
      ? resolutionCandidate
      : DEFAULT_MOTION_VIDEO_CONFIG.resolution,
    characterOrientation: orientationCandidate === "image" || orientationCandidate === "video"
      ? orientationCandidate
      : DEFAULT_MOTION_VIDEO_CONFIG.characterOrientation,
  };
}

export function estimateV42MotionCredits(raw: RawConfig, durationSeconds: number | null | undefined) {
  if (!durationSeconds || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  const config = coerceV42MotionConfig(raw);
  return estimatedMotionCredits(durationSeconds, config.resolution) * v42GenerationCount(raw);
}

export function coerceV42AnimationConfig(raw: RawConfig): ImageAnimationConfig {
  const requestedModel = text(raw, "model") as ImageAnimationModel;
  const model = IMAGE_ANIMATION_MODELS.includes(requestedModel) ? requestedModel : DEFAULT_IMAGE_ANIMATION_CONFIG.model;

  const requestedResolution = text(raw, "resolution", "res", "videoRes").toLowerCase() as ImageAnimationResolution;
  const allowedResolutions = supportedAnimationResolutions(model);
  const resolution = allowedResolutions.includes(requestedResolution)
    ? requestedResolution
    : defaultAnimationResolution(model);

  const requestedDuration = Math.round(numeric(raw, "durationSeconds", "duration", "videoDuration") ?? DEFAULT_IMAGE_ANIMATION_CONFIG.durationSeconds);
  const minDuration = model.startsWith("seedance-") ? 4 : 3;
  const durationSeconds = Math.max(minDuration, Math.min(maxAnimationDuration(model), requestedDuration));

  const movementCandidate = text(raw, "movement") as ImageAnimationMovement;
  const movement: ImageAnimationMovement = movementCandidate === "subtle" || movementCandidate === "dynamic" || movementCandidate === "natural"
    ? movementCandidate
    : DEFAULT_IMAGE_ANIMATION_CONFIG.movement;

  const aspectCandidate = text(raw, "aspectRatio", "ratio", "videoRatio") as ImageAnimationAspectRatio;
  const aspectRatio = IMAGE_ANIMATION_ASPECT_RATIOS.includes(aspectCandidate)
    ? aspectCandidate
    : DEFAULT_IMAGE_ANIMATION_CONFIG.aspectRatio;

  return { model, resolution, durationSeconds, movement, aspectRatio };
}

export function estimateV42AnimationCredits(raw: RawConfig) {
  return estimatedImageAnimationCredits(coerceV42AnimationConfig(raw)) * v42GenerationCount(raw);
}

export function formatV42Credits(value: number) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
}
