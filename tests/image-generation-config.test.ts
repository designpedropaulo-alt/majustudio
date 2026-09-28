import { describe, expect, it } from "vitest";
import { DEFAULT_IMAGE_GENERATION_CONFIG, IMAGE_QUALITIES, IMAGE_RESOLUTIONS, estimatedImageCredits, parseImageGenerationConfig } from "../src/shared/image-generation-config";

describe("image generation configuration", () => {
  it("defaults older image nodes and rejects unsupported model settings", () => {
    expect(parseImageGenerationConfig(undefined)).toEqual(DEFAULT_IMAGE_GENERATION_CONFIG);
    expect(parseImageGenerationConfig({ ...DEFAULT_IMAGE_GENERATION_CONFIG, model: "arbitrary-provider" })).toBeNull();
    expect(parseImageGenerationConfig({ ...DEFAULT_IMAGE_GENERATION_CONFIG, aspectRatio: "auto", resolution: "4K" })).toBeNull();
  });

  it("returns the official fixed credit estimate for every quality and resolution", () => {
    expect(IMAGE_QUALITIES.flatMap((quality) => IMAGE_RESOLUTIONS.map((resolution) => estimatedImageCredits({ quality, resolution })))).toHaveLength(15);
    expect(estimatedImageCredits({ quality: "medium", resolution: "1K" })).toBe(2.95);
    expect(estimatedImageCredits({ quality: "max", resolution: "2K" })).toBe(95.74);
  });
});
