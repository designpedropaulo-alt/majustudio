import fs from "node:fs";
import { describe, expect, it } from "vitest";

const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-video-unified.css", "utf8");

describe("Canvas unified video product", () => {
  it("keeps one visible video composer while legacy kinds stay internal", () => {
    expect(inspector).toContain('ariaLabel="Modelo de vídeo"');
    expect(inspector).toContain('Kling 3.0 Motion Control');
    expect(inspector).toContain('Kling 3.0 Turbo');
    expect(inspector).toContain('Seedance 2.5');
    expect(inspector).toContain('kind: "video_replicate"');
    expect(inspector).toContain('kind: "video_animate"');
  });

  it("normalizes connected media roles when the model mode changes", () => {
    expect(inspector).toContain("normalizedVideoRole");
    expect(inspector).toContain('return mode === "motion" ? "source" : "reference"');
    expect(inspector).toContain('return "anchor"');
  });

  it("shows simple media requirements instead of technical node kinds", () => {
    expect(inspector).toContain("canvasV4VideoInputs");
    expect(inspector).toContain("Imagem âncora");
    expect(inspector).toContain("Vídeo de movimento");
    expect(inspector).toContain("Imagem inicial");
    expect(css).toContain(".canvasV4VideoInputPill.ready");
  });
});
