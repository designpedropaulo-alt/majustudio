export const IMAGE_MODELS = [
  "gpt-image-2.5-flare",
  "gpt-image-2.5-sunburst",
  "nano-banana-pro",
  "flux-2-pro",
] as const;
export const IMAGE_QUALITIES = ["low", "medium", "high", "xhigh", "max"] as const;
export const IMAGE_RESOLUTIONS = ["1K", "2K", "4K"] as const;
export const IMAGE_ASPECT_RATIOS = ["auto", "1:1", "2:3", "3:2", "4:3", "3:4", "4:5", "5:4", "16:9", "9:16", "21:9"] as const;

export type ImageModel = (typeof IMAGE_MODELS)[number];
export type ImageQuality = (typeof IMAGE_QUALITIES)[number];
export type ImageResolution = (typeof IMAGE_RESOLUTIONS)[number];
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];
export type ImageGenerationConfig = { model: ImageModel; quality: ImageQuality; resolution: ImageResolution; aspectRatio: ImageAspectRatio };

export const DEFAULT_IMAGE_GENERATION_CONFIG: ImageGenerationConfig = {
  model: "gpt-image-2.5-flare",
  quality: "medium",
  resolution: "1K",
  aspectRatio: "1:1",
};

const GPT_IMAGE_CREDITS: Record<ImageQuality, Record<ImageResolution, number>> = {
  low: { "1K": 1.31, "2K": 2.65, "4K": 2.47 },
  medium: { "1K": 2.95, "2K": 5.99, "4K": 5.81 },
  high: { "1K": 11.78, "2K": 23.94, "4K": 22.39 },
  xhigh: { "1K": 20.93, "2K": 42.55, "4K": 39.78 },
  max: { "1K": 47.11, "2K": 95.74, "4K": 89.51 },
};

const FIXED_MODEL_CREDITS: Partial<Record<ImageModel, Partial<Record<ImageResolution, number>>>> = {
  "nano-banana-pro": { "1K": 8, "2K": 8, "4K": 14 },
  "flux-2-pro": { "1K": 6, "2K": 9 },
};

export function imageModelSupportsQuality(model: ImageModel) {
  return model === "gpt-image-2.5-flare" || model === "gpt-image-2.5-sunburst";
}

export function imageModelSupportsResolution(model: ImageModel, resolution: ImageResolution) {
  return !(model === "flux-2-pro" && resolution === "4K");
}

export function imageModelSupportsAutoRatio(model: ImageModel) {
  return model !== "flux-2-pro";
}

export function estimatedImageCredits(
  config: Pick<ImageGenerationConfig, "quality" | "resolution"> & Partial<Pick<ImageGenerationConfig, "model">>,
) {
  const model = config.model ?? DEFAULT_IMAGE_GENERATION_CONFIG.model;
  const fixed = FIXED_MODEL_CREDITS[model]?.[config.resolution];
  if (typeof fixed === "number") return fixed;
  return GPT_IMAGE_CREDITS[config.quality][config.resolution];
}

export function parseImageGenerationConfig(value: unknown): ImageGenerationConfig | null {
  if (value === undefined || value === null) return { ...DEFAULT_IMAGE_GENERATION_CONFIG };
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!IMAGE_MODELS.includes(raw.model as ImageModel) ||
      !IMAGE_QUALITIES.includes(raw.quality as ImageQuality) ||
      !IMAGE_RESOLUTIONS.includes(raw.resolution as ImageResolution) ||
      !IMAGE_ASPECT_RATIOS.includes(raw.aspectRatio as ImageAspectRatio)) return null;

  const model = raw.model as ImageModel;
  const resolution = raw.resolution as ImageResolution;
  const aspectRatio = raw.aspectRatio as ImageAspectRatio;
  if (!imageModelSupportsResolution(model, resolution)) return null;
  if (aspectRatio === "auto" && (!imageModelSupportsAutoRatio(model) || resolution !== "1K")) return null;

  return {
    model,
    quality: raw.quality as ImageQuality,
    resolution,
    aspectRatio,
  };
}
