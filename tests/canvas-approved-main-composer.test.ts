import fs from "node:fs";
import { describe, expect, it } from "vitest";

const main = fs.readFileSync("src/client/main.tsx", "utf8");
const wrapper = fs.readFileSync("src/client/canvas/CanvasPage.tsx", "utf8");
const composer = fs.readFileSync("src/client/canvas/CanvasMainComposer.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas/canvas-main-composer.css", "utf8");

describe("approved Canvas main composer", () => {
  it("routes the app through the organized Canvas wrapper", () => {
    expect(main).toContain('import { CanvasPage } from "./canvas/CanvasPage";');
    expect(wrapper).toContain('CanvasPage as LegacyCanvasPage');
    expect(wrapper).toContain("<CanvasMainComposer />");
  });

  it("keeps the composer centered at the bottom", () => {
    expect(css).toMatch(/\.canvasMainComposer\s*\{[\s\S]*?left:\s*50%/);
    expect(css).toMatch(/\.canvasMainComposer\s*\{[\s\S]*?bottom:\s*28px/);
    expect(css).toContain("transform: translateX(-50%)");
  });

  it("bridges the composer plus button to the real Canvas palette", () => {
    expect(composer).toContain('document.querySelector<HTMLButtonElement>(".canvasPaletteTrigger")');
    expect(composer).toContain("trigger?.click()");
    expect(composer).toContain("onClick={openCanvasLibrary}");
  });

  it("supports image and video composer modes", () => {
    expect(composer).toContain('type ComposerMode = "image" | "video"');
    expect(composer).toContain('setMode("image")');
    expect(composer).toContain('setMode("video")');
    expect(composer).toContain("GPT 2.5 Sunburst");
    expect(composer).toContain("Kling 3.0 Turbo");
  });

  it("does not pretend the main composer is wired to generation yet", () => {
    expect(composer).toContain('className="canvasMainComposerSubmit"');
    expect(composer).toContain("disabled");
    expect(composer).not.toContain("executeCanvasImageGeneration");
    expect(composer).not.toContain("executeCanvasImageAnimation");
  });
});
