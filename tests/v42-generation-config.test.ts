import { describe, expect, it } from "vitest";
import {
  coerceV42AnimationConfig,
  coerceV42ImageConfig,
  coerceV42MotionConfig,
  estimateV42AnimationCredits,
  estimateV42ImageCredits,
  estimateV42MotionCredits,
  v42GenerationCount,
} from "../src/client/canvas-v42/v42-generation-config";

describe("v42 generation config and credits", () => {
  it("uses the shared image default instead of a private Canvas default", () => {
    expect(coerceV42ImageConfig(undefined)).toEqual({
      model: "gpt-image-2.5-flare",
      quality: "medium",
      resolution: "1K",
      aspectRatio: "1:1",
    });
  });

  it("normalizes image aliases and multiplies credits by quantity", () => {
    const raw = {
      model: "gpt-image-2.5-sunburst",
      quality: "high",
      imageRes: "2K",
      imageRatio: "9:16",
      count: 3,
    };
    expect(coerceV42ImageConfig(raw)).toEqual({
      model: "gpt-image-2.5-sunburst",
      quality: "high",
      resolution: "2K",
      aspectRatio: "9:16",
    });
    expect(estimateV42ImageCredits(raw)).toBeCloseTo(23.94 * 3);
  });

  it("normalizes motion settings and prices by source duration, resolution and quantity", () => {
    const raw = { videoRes: "1080p", orientation: "image", quantity: 2 };
    expect(coerceV42MotionConfig(raw)).toEqual({
      model: "kling-3.0-motion-control",
      resolution: "1080p",
      characterOrientation: "image",
    });
    expect(estimateV42MotionCredits(raw, 5)).toBe(150);
    expect(estimateV42MotionCredits(raw, null)).toBeNull();
  });

  it("normalizes image animation model, duration and count using provider pricing", () => {
    const raw = {
      model: "seedance-2-fast",
      videoRes: "720p",
      videoDuration: "8s",
      movement: "dynamic",
      videoRatio: "9:16",
      count: 2,
    };
    expect(coerceV42AnimationConfig(raw)).toEqual({
      model: "seedance-2-fast",
      resolution: "720p",
      durationSeconds: 8,
      movement: "dynamic",
      aspectRatio: "9:16",
    });
    expect(estimateV42AnimationCredits(raw)).toBe(28 * 8 * 2);
  });

  it("clamps generation quantity to the supported x1-x4 range", () => {
    expect(v42GenerationCount({ count: 0 })).toBe(1);
    expect(v42GenerationCount({ count: 3 })).toBe(3);
    expect(v42GenerationCount({ count: 99 })).toBe(4);
  });
});
