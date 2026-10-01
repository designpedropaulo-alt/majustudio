import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const productCss = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");

describe("Canvas four product palette", () => {
  it("keeps the legacy execution kinds available internally for saved boards", () => {
    expect(canvas).toContain('video_replicate: "Replicar movimento"');
    expect(canvas).toContain('video_animate: "Animar imagem"');
    expect(canvas).toContain('kind === "video_replicate"');
    expect(canvas).toContain('kind === "video_animate"');
  });

  it("exposes only four product entries for new creation", () => {
    expect(productCss).toContain(".canvasPaletteGrid > button:nth-child(n+5)");
    expect(productCss).toContain("display:none !important");
    expect(productCss).toContain('content:"Upload"');
    expect(productCss).toContain('content:"Texto"');
    expect(productCss).toContain('content:"Imagem"');
    expect(productCss).toContain('content:"Vídeo"');
  });

  it("keeps Texto available in the final product palette", () => {
    expect(productCss).toContain(".canvasPaletteGrid > button:nth-child(2)");
    expect(productCss).toContain('content:"Texto"');
  });

  it("presents legacy video action nodes as the single Vídeo product", () => {
    expect(productCss).toContain(".canvasNode-video_animate");
    expect(productCss).toContain(".canvasNode-video_replicate");
  });
});
