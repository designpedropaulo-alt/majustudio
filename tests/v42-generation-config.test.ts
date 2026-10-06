import fs from "node:fs";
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
  it("preserves the approved Canvas image default while sharing provider validation and pricing", () => {
    expect(coerceV42ImageConfig(undefined)).toEqual({
      model: "gpt-image-2.5-flare",
      quality: "medium",
      resolution: "2K",
      aspectRatio: "4:5",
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

  it("preserves uploaded and generated video duration for Motion preflight", () => {
    const migration29 = fs.readFileSync("migrations/0029_library_video_duration.sql", "utf8");
    const migration30 = fs.readFileSync("migrations/0030_generated_video_library_duration.sql", "utf8");
    const preflight = fs.readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    const upload = fs.readFileSync("src/client/canvas-v42/canvas-v42-upload.ts", "utf8");
    expect(migration29).toContain("ADD COLUMN duration_seconds REAL");
    expect(migration30).toContain("outputDurationSeconds");
    expect(migration30).toContain("trg_library_generated_video_duration");
    expect(preflight).toContain("CAST(json_extract(metadata_json,'$.outputDurationSeconds') AS REAL)");
    expect(preflight).toContain("duration_seconds");
    expect(upload).toContain('form.set("durationSeconds"');
  });

  it("exposes writable model config to the connected runtime", () => {
    const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
    const adapter = fs.readFileSync("src/client/canvas-v42/croqui/dom-adapter.ts", "utf8");
    expect(exposure).toContain("setCreateConfig(patch)");
    expect(exposure).toContain("setManualConfig(nodeId,patch)");
    expect(adapter).toContain("setCreateConfig(patch: Record<string, unknown>): void");
    expect(adapter).toContain("setManualConfig(nodeId: string, patch: Record<string, unknown>): void");
  });

  it("wires real credit estimates and selected video config into the connected runtime", () => {
    const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
    const generation = fs.readFileSync("src/client/canvas-v42/croqui/generation-runtime.ts", "utf8");
    const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
    const runtimeSurface = `${runtime}\n${settings}`;
    const persistence = fs.readFileSync("src/client/canvas-v42/croqui/persistence-runtime.ts", "utf8");
    const chrome = fs.readFileSync("src/client/canvas-v42/croqui/project-chrome.ts", "utf8");
    const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
    expect(runtimeSurface).toContain("estimateV42ImageCredits");
    expect(runtimeSurface).toContain("estimateV42AnimationCredits");
    expect(runtimeSurface).toContain("estimateV42MotionCredits");
    expect(generation).toContain("runtime.generateVideo({ sourceNodeId: nodeId, snapshot, config })");
    expect(runtimeSurface).toContain('ref${references === 1 ? "" : "s"} incluída');
    expect(runtimeSurface).toContain("As referências/DNA fazem parte do pedido");
    expect(runtimeSurface).toContain("GPT Image 2.5 · Flare");
    expect(runtimeSurface).toContain("GPT Image 2.5 · Sunburst");
    expect(runtimeSurface).toContain("Kling 3.0 · Motion Control");
    expect(runtimeSurface).toContain("IMAGE_ANIMATION_MODELS");
    expect(runtime).toContain("bindRealSettingsControls");
    expect(runtimeSurface).toContain("openCanonicalSettings");
    expect(runtimeSurface).toContain("v42CanonicalSettings");
    expect(runtimeSurface).toContain('kind === "video_animate" ? "▶ Animar"');
    expect(runtimeSurface).toContain('"▶ Replicar"');
    expect(runtimeSurface).toContain("v42AspectGlyph");
    expect(runtimeSurface).not.toContain('const legacyLabels = new Set(["Kling", "Runway", "Fast"])');
    expect(runtimeSurface).not.toContain("hideLegacyVideoModelUi");
    expect(bridge).toContain("coerceV42AnimationConfig");
    expect(bridge).toContain("coerceV42ImageConfig");
    expect(bridge).toContain("coerceV42MotionConfig");
    expect(bridge).toContain("saveNodeGenerationConfig");
    expect(runtimeSurface).toContain("hydratePersistedGenerationConfigs");
    expect(persistence).toContain("majustudio:v42-config-change");
    expect(chrome).toContain('fetch("/api/provider-account", { cache: "no-store" })');
    expect(chrome).toContain("Saldo PoYo:");
    expect(bridge).toContain("for (let index = 0; index < quantity; index += 1)");
  });
});
