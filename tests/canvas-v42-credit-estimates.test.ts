import { describe, expect, it } from "vitest";
import {
  V42_DEFAULT_IMAGE_CONFIG,
  coerceV42AnimationConfig,
  coerceV42ImageConfig,
  coerceV42MotionConfig,
  estimateV42AnimationCredits,
  estimateV42ImageCredits,
  estimateV42MotionCredits,
  v42GenerationCount,
} from "../src/client/canvas-v42/v42-generation-config";

describe("Canvas v42 generation config and credits", () => {
  it("preserves the approved Canvas image default while using the shared provider model", () => {
    expect(V42_DEFAULT_IMAGE_CONFIG).toEqual({
      model: "gpt-image-2.5-flare",
      quality: "medium",
      resolution: "2K",
      aspectRatio: "4:5",
    });
    expect(coerceV42ImageConfig({})).toEqual(V42_DEFAULT_IMAGE_CONFIG);
  });

  it("uses the selected image model and multiplies credits by quantity", () => {
    const config = { model: "gpt-image-2.5-sunburst", quality: "medium", resolution: "2K", aspectRatio: "9:16", count: 3 };
    expect(coerceV42ImageConfig(config)).toMatchObject({
      model: "gpt-image-2.5-sunburst",
      quality: "medium",
      resolution: "2K",
      aspectRatio: "9:16",
    });
    expect(estimateV42ImageCredits(config)).toBeCloseTo(17.97, 5);
  });

  it("calculates image-animation credits from model, resolution, duration and quantity", () => {
    const config = { model: "kling-3.0-turbo/standard", resolution: "720p", durationSeconds: 5, movement: "natural", aspectRatio: "9:16", count: 2 };
    expect(coerceV42AnimationConfig(config)).toMatchObject({
      model: "kling-3.0-turbo/standard",
      resolution: "720p",
      durationSeconds: 5,
      movement: "natural",
      aspectRatio: "9:16",
    });
    expect(estimateV42AnimationCredits(config)).toBe(170);
  });

  it("calculates Motion Control credits from source duration, resolution and quantity", () => {
    const config = { resolution: "1080p", characterOrientation: "video", count: 2 };
    expect(coerceV42MotionConfig(config)).toEqual({
      model: "kling-3.0-motion-control",
      resolution: "1080p",
      characterOrientation: "video",
    });
    expect(estimateV42MotionCredits(config, 10)).toBe(300);
    expect(estimateV42MotionCredits(config, null)).toBeNull();
  });

  it("clamps Canvas quantity to x1 through x4", () => {
    expect(v42GenerationCount({ count: 0 })).toBe(1);
    expect(v42GenerationCount({ count: 3 })).toBe(3);
    expect(v42GenerationCount({ count: 99 })).toBe(4);
  });
});
