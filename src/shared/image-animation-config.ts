export type ImageAnimationResolution = "720p" | "1080p";
export type ImageAnimationMovement = "subtle" | "natural" | "dynamic";
export type ImageAnimationModel = "kling-3.0-turbo/standard" | "kling-3.0-turbo/pro";

export type ImageAnimationConfig = {
  model: ImageAnimationModel;
  resolution: ImageAnimationResolution;
  durationSeconds: number;
  movement: ImageAnimationMovement;
};

export const DEFAULT_IMAGE_ANIMATION_CONFIG: ImageAnimationConfig = {
  model: "kling-3.0-turbo/standard",
  resolution: "720p",
  durationSeconds: 5,
  movement: "natural",
};

export function imageAnimationModelForResolution(resolution: ImageAnimationResolution): ImageAnimationModel {
  return resolution === "1080p" ? "kling-3.0-turbo/pro" : "kling-3.0-turbo/standard";
}

export function estimatedImageAnimationCredits(config: Pick<ImageAnimationConfig, "resolution" | "durationSeconds">) {
  const rate = config.resolution === "1080p" ? 22 : 17;
  return Math.max(0, config.durationSeconds) * rate;
}

export function parseImageAnimationConfig(value: unknown): ImageAnimationConfig | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const resolution = raw.resolution === "1080p" ? "1080p" : raw.resolution === "720p" ? "720p" : null;
  const durationSeconds = typeof raw.durationSeconds === "number" ? Math.round(raw.durationSeconds) : NaN;
  const movement = raw.movement === "subtle" || raw.movement === "natural" || raw.movement === "dynamic" ? raw.movement : null;
  if (!resolution || !Number.isFinite(durationSeconds) || durationSeconds < 3 || durationSeconds > 15 || !movement) return null;
  const expectedModel = imageAnimationModelForResolution(resolution);
  if (raw.model !== expectedModel) return null;
  return { model: expectedModel, resolution, durationSeconds, movement };
}
