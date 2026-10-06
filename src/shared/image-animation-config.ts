export const IMAGE_ANIMATION_MODELS = [
  "kling-3.0-turbo/standard",
  "kling-3.0-turbo/pro",
  "seedance-2.5-preview",
  "seedance-2.5",
  "seedance-2",
  "seedance-2-fast",
  "seedance-2-mini",
] as const;

export const IMAGE_ANIMATION_ASPECT_RATIOS = ["auto", "9:16", "3:4", "1:1", "16:9", "21:9", "4:3"] as const;
export type ImageAnimationResolution = "480p" | "720p" | "1080p";
export type ImageAnimationMovement = "subtle" | "natural" | "dynamic";
export type ImageAnimationModel = typeof IMAGE_ANIMATION_MODELS[number];
export type ImageAnimationAspectRatio = typeof IMAGE_ANIMATION_ASPECT_RATIOS[number];

export type ImageAnimationConfig = {
  model: ImageAnimationModel;
  resolution: ImageAnimationResolution;
  durationSeconds: number;
  movement: ImageAnimationMovement;
  aspectRatio: ImageAnimationAspectRatio;
};

export const DEFAULT_IMAGE_ANIMATION_CONFIG: ImageAnimationConfig = {
  model: "kling-3.0-turbo/standard",
  resolution: "720p",
  durationSeconds: 5,
  movement: "natural",
  aspectRatio: "auto",
};

export function imageAnimationModelForResolution(resolution: ImageAnimationResolution): ImageAnimationModel {
  return resolution === "1080p" ? "kling-3.0-turbo/pro" : "kling-3.0-turbo/standard";
}

export function providerModelForImageAnimation(model: ImageAnimationModel) {
  return model === "seedance-2.5-preview" ? "seedance-2.5" : model;
}

export function imageAnimationModelLabel(model: ImageAnimationModel) {
  if (model === "seedance-2.5-preview") return "Seedance 2.5 (Preview)";
  if (model === "seedance-2.5") return "Seedance 2.5";
  if (model === "seedance-2") return "Seedance 2.0";
  if (model === "seedance-2-fast") return "Seedance 2.0 Fast";
  if (model === "seedance-2-mini") return "Seedance 2.0 Mini";
  if (model === "kling-3.0-turbo/pro") return "Kling 3.0 Turbo · Pro (1080p)";
  return "Kling 3.0 Turbo · Standard (720p)";
}

export function supportedAnimationResolutions(model: ImageAnimationModel): ImageAnimationResolution[] {
  if (model === "seedance-2.5-preview") return ["480p"];
  if (model === "seedance-2-fast" || model === "seedance-2-mini") return ["480p", "720p"];
  if (model === "seedance-2.5" || model === "seedance-2") return ["480p", "720p", "1080p"];
  return ["720p", "1080p"];
}

export function defaultAnimationResolution(model: ImageAnimationModel): ImageAnimationResolution {
  if (model === "seedance-2.5-preview") return "480p";
  if (model.startsWith("seedance-")) return "720p";
  return model === "kling-3.0-turbo/pro" ? "1080p" : "720p";
}

export function maxAnimationDuration(model: ImageAnimationModel) {
  return model === "seedance-2.5" || model === "seedance-2.5-preview" ? 30 : 15;
}

export function estimatedImageAnimationCredits(config: Pick<ImageAnimationConfig, "model" | "resolution" | "durationSeconds">) {
  let rate = 0;
  if (config.model === "kling-3.0-turbo/standard" || config.model === "kling-3.0-turbo/pro") {
    rate = config.resolution === "1080p" ? 22 : 17;
  } else if (config.model === "seedance-2.5" || config.model === "seedance-2.5-preview") {
    rate = config.resolution === "1080p" ? 114 : config.resolution === "720p" ? 63 : 28;
  } else if (config.model === "seedance-2") {
    rate = config.resolution === "1080p" ? 90 : config.resolution === "720p" ? 40 : 20;
  } else if (config.model === "seedance-2-fast") {
    rate = config.resolution === "720p" ? 28 : 14;
  } else if (config.model === "seedance-2-mini") {
    rate = config.resolution === "720p" ? 24 : 10;
  }
  return Math.max(0, config.durationSeconds) * rate;
}

export function parseImageAnimationConfig(value: unknown): ImageAnimationConfig | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const model = IMAGE_ANIMATION_MODELS.includes(raw.model as ImageAnimationModel) ? raw.model as ImageAnimationModel : null;
  const resolution = raw.resolution === "480p" || raw.resolution === "720p" || raw.resolution === "1080p" ? raw.resolution : null;
  const durationSeconds = typeof raw.durationSeconds === "number" ? Math.round(raw.durationSeconds) : NaN;
  const movement = raw.movement === "subtle" || raw.movement === "natural" || raw.movement === "dynamic" ? raw.movement : null;
  const aspectRatio = IMAGE_ANIMATION_ASPECT_RATIOS.includes(raw.aspectRatio as ImageAnimationAspectRatio)
    ? raw.aspectRatio as ImageAnimationAspectRatio
    : "auto";
  if (!model || !resolution || !movement) return null;
  if (!supportedAnimationResolutions(model).includes(resolution)) return null;
  if (!Number.isFinite(durationSeconds) || durationSeconds < (model.startsWith("seedance-") ? 4 : 3) || durationSeconds > maxAnimationDuration(model)) return null;
  if (model === "kling-3.0-turbo/standard" && resolution !== "720p") return null;
  if (model === "kling-3.0-turbo/pro" && resolution !== "1080p") return null;
  return { model, resolution, durationSeconds, movement, aspectRatio };
}
