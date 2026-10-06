import fs from "node:fs";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");

describe("v42 responsive real settings", () => {
  it("replaces legacy mock settings with provider-backed controls", () => {
    expect(runtime).toContain("IMAGE_QUALITIES");
    expect(runtime).toContain("IMAGE_RESOLUTIONS");
    expect(runtime).toContain("IMAGE_ASPECT_RATIOS");
    expect(runtime).toContain("IMAGE_ANIMATION_MODELS");
    expect(runtime).toContain("supportedAnimationResolutions");
    expect(runtime).toContain("MOTION_VIDEO_RESOLUTIONS");
    expect(runtime).toContain("MOTION_CHARACTER_ORIENTATIONS");
    expect(runtime).toContain("Kling 3.0 · Motion Control");
    expect(runtime).toContain("imageAnimationModelLabel");
    expect(runtime).not.toContain("Flux Pro");
    expect(runtime).not.toContain("Imagen");
  });

  it("keeps settings usable on narrow viewports and long labels", () => {
    expect(runtime).toContain("width:min(440px,calc(100vw - 24px))");
    expect(runtime).toContain("max-height:min(620px,calc(100vh - 24px))");
    expect(runtime).toContain("overflow:auto");
    expect(runtime).toContain("overflow-wrap:anywhere");
    expect(runtime).toContain("text-overflow:ellipsis");
    expect(runtime).toContain("@media (max-width:760px)");
    expect(runtime).toContain("bottom:12px!important");
    expect(runtime).toContain("grid-template-columns:1fr");
    expect(runtime).toContain(".node{max-width:calc(100vw - 24px)!important}");
  });

  it("uses native selects for every real dropdown", () => {
    expect(runtime).toContain('const select = document.createElement("select")');
    expect(runtime).toContain('select.addEventListener("change"');
    expect(runtime).toContain('selectField("Modelo"');
    expect(runtime).toContain('selectField("Qualidade"');
    expect(runtime).toContain('selectField("Resolução"');
    expect(runtime).toContain('selectField("Proporção"');
    expect(runtime).toContain('selectField("Quantidade"');
  });
});
