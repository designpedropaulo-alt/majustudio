import { describe, expect, it } from "vitest";
import { DEFAULT_IMAGE_GENERATION_CONFIG, IMAGE_MODELS, IMAGE_QUALITIES, IMAGE_RESOLUTIONS, estimatedImageCredits, imageModelSupportsResolution, parseImageGenerationConfig } from "../src/shared/image-generation-config";

describe("image generation configuration", () => {
  it("defaults older image nodes and rejects unsupported model settings", () => {
    expect(parseImageGenerationConfig(undefined)).toEqual(DEFAULT_IMAGE_GENERATION_CONFIG);
    expect(parseImageGenerationConfig({ ...DEFAULT_IMAGE_GENERATION_CONFIG, model: "arbitrary-provider" })).toBeNull();
    expect(parseImageGenerationConfig({ ...DEFAULT_IMAGE_GENERATION_CONFIG, aspectRatio: "auto", resolution: "4K" })).toBeNull();
  });

  it("returns provider-aware credit estimates and model constraints", () => {
    expect(IMAGE_MODELS).toContain("nano-banana-pro");
    expect(IMAGE_MODELS).toContain("flux-2-pro");
    expect(IMAGE_QUALITIES.flatMap((quality) => IMAGE_RESOLUTIONS.map((resolution) => estimatedImageCredits({ quality, resolution })))).toHaveLength(15);
    expect(estimatedImageCredits({ model: "gpt-image-2.5-flare", quality: "medium", resolution: "1K" })).toBe(2.95);
    expect(estimatedImageCredits({ model: "nano-banana-pro", quality: "medium", resolution: "2K" })).toBe(8);
    expect(estimatedImageCredits({ model: "nano-banana-pro", quality: "medium", resolution: "4K" })).toBe(14);
    expect(estimatedImageCredits({ model: "flux-2-pro", quality: "medium", resolution: "1K" })).toBe(6);
    expect(estimatedImageCredits({ model: "flux-2-pro", quality: "medium", resolution: "2K" })).toBe(9);
    expect(imageModelSupportsResolution("flux-2-pro", "4K")).toBe(false);
  });

  it("rejects FLUX.2 settings that PoYo does not support", () => {
    expect(parseImageGenerationConfig({ ...DEFAULT_IMAGE_GENERATION_CONFIG, model: "flux-2-pro", resolution: "4K" })).toBeNull();
    expect(parseImageGenerationConfig({ ...DEFAULT_IMAGE_GENERATION_CONFIG, model: "flux-2-pro", aspectRatio: "auto" })).toBeNull();
  });
});
