import fs from "node:fs";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");

describe("v42 responsive canonical settings", () => {
  it("reuses the approved Studio settings language with provider-backed controls", () => {
    expect(runtime).toContain("IMAGE_QUALITIES");
    expect(runtime).toContain("IMAGE_RESOLUTIONS");
    expect(runtime).toContain("IMAGE_ASPECT_RATIOS");
    expect(runtime).toContain("IMAGE_ANIMATION_MODELS");
    expect(runtime).toContain("supportedAnimationResolutions");
    expect(runtime).toContain("MOTION_VIDEO_RESOLUTIONS");
    expect(runtime).toContain("MOTION_CHARACTER_ORIENTATIONS");
    expect(runtime).toContain("Kling 3.0 · Motion Control");
    expect(runtime).toContain("imageAnimationModelLabel");
    expect(runtime).toContain("settingsBlock");
    expect(runtime).toContain("settingsSegment");
    expect(runtime).toContain("settingsChoice");
    expect(runtime).toContain("modelSelectBtn");
    expect(runtime).not.toContain("data-v42-real-settings");
    expect(runtime).not.toContain("v42SelectButton");
    expect(runtime).not.toContain("Flux Pro");
    expect(runtime).not.toContain("Imagen");
  });

  it("restores aspect-ratio size glyphs and keeps the approved panel responsive", () => {
    expect(runtime).toContain("v42AspectGlyph");
    expect(runtime).toContain("v42AspectChoice");
    expect(runtime).toContain("glyph.style.width");
    expect(runtime).toContain("glyph.style.height");
    expect(runtime).toContain("@media (max-width:760px)");
    expect(runtime).toContain("width:min(310px,calc(100vw - 24px))");
    expect(runtime).toContain("max-height:min(620px,calc(100vh - 96px))");
    expect(runtime).toContain("overflow-wrap:anywhere");
    expect(runtime).toContain("text-overflow:ellipsis");
    expect(runtime).toContain(".node{max-width:calc(100vw - 24px)!important}");
  });

  it("uses the canonical model dropdown button and segmented controls", () => {
    expect(runtime).toContain("v42CanonicalModelMenu");
    expect(runtime).toContain("v42CanonicalModelWrap");
    expect(runtime).toContain("data-v42-canonical-model-menu");
    expect(runtime).toContain("position:fixed!important;z-index:2147483640!important");
    expect(runtime).toContain("positionCanonicalSettings");
    expect(runtime).toContain("viewportSafeTop");
    expect(runtime).toContain('settingBlock("Modelo"');
    expect(runtime).toContain('settingBlock("Qualidade"');
    expect(runtime).toContain('settingBlock("Proporção"');
    expect(runtime).toContain('settingBlock("Resolução"');
    expect(runtime).toContain('settingBlock("Variações"');
  });
});
