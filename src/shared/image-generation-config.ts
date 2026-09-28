export const IMAGE_MODELS = ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"] as const;
export const IMAGE_QUALITIES = ["low", "medium", "high", "xhigh", "max"] as const;
export const IMAGE_RESOLUTIONS = ["1K", "2K", "4K"] as const;
export const IMAGE_ASPECT_RATIOS = ["auto", "1:1", "2:3", "3:2", "4:3", "3:4", "4:5", "5:4", "16:9", "9:16", "21:9"] as const;

export type ImageModel = (typeof IMAGE_MODELS)[number];
export type ImageQuality = (typeof IMAGE_QUALITIES)[number];
export type ImageResolution = (typeof IMAGE_RESOLUTIONS)[number];
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];
export type ImageGenerationConfig = { model: ImageModel; quality: ImageQuality; resolution: ImageResolution; aspectRatio: ImageAspectRatio };

export const DEFAULT_IMAGE_GENERATION_CONFIG: ImageGenerationConfig = { model: "gpt-image-2.5-flare", quality: "medium", resolution: "1K", aspectRatio: "1:1" };
const IMAGE_CREDITS: Record<ImageQuality, Record<ImageResolution, number>> = {
  low: { "1K": 1.31, "2K": 2.65, "4K": 2.47 },
  medium: { "1K": 2.95, "2K": 5.99, "4K": 5.81 },
  high: { "1K": 11.78, "2K": 23.94, "4K": 22.39 },
  xhigh: { "1K": 20.93, "2K": 42.55, "4K": 39.78 },
  max: { "1K": 47.11, "2K": 95.74, "4K": 89.51 },
};

export function estimatedImageCredits(config: Pick<ImageGenerationConfig, "quality" | "resolution">) {
  return IMAGE_CREDITS[config.quality][config.resolution];
}

export function parseImageGenerationConfig(value: unknown): ImageGenerationConfig | null {
  if (value === undefined || value === null) return { ...DEFAULT_IMAGE_GENERATION_CONFIG };
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!IMAGE_MODELS.includes(raw.model as ImageModel) || !IMAGE_QUALITIES.includes(raw.quality as ImageQuality) ||
      !IMAGE_RESOLUTIONS.includes(raw.resolution as ImageResolution) || !IMAGE_ASPECT_RATIOS.includes(raw.aspectRatio as ImageAspectRatio) ||
      (raw.aspectRatio === "auto" && raw.resolution !== "1K")) return null;
  return { model: raw.model as ImageModel, quality: raw.quality as ImageQuality, resolution: raw.resolution as ImageResolution, aspectRatio: raw.aspectRatio as ImageAspectRatio };
}
