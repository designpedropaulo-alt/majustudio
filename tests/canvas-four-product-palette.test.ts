import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const productCss = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");

describe("Canvas four product palette", () => {
  it("keeps legacy video execution kinds available internally for saved boards", () => {
    expect(canvas).toContain('video_replicate: "Vídeo"');
    expect(canvas).toContain('video_animate: "Vídeo"');
    expect(canvas).toContain('kind === "video_replicate"');
    expect(canvas).toContain('kind === "video_animate"');
  });

  it("exposes exactly four product entries structurally for new creation", () => {
    expect(canvas).toContain('const PALETTE_KINDS: CanvasNodeKind[] = ["upload", "text", "image", "video_animate"]');
    expect(canvas).not.toContain('PALETTE_KINDS: CanvasNodeKind[] = ["upload", "text", "image", "video_animate", "video_replicate"');
    expect(productCss).not.toContain("button:nth-child(n+5)");
    expect(productCss).toContain('content:"Upload"');
    expect(productCss).toContain('content:"Texto"');
    expect(productCss).toContain('content:"Imagem"');
    expect(productCss).toContain('content:"Vídeo"');
  });

  it("keeps Texto available in the final product palette", () => {
    expect(productCss).toContain(".canvasPaletteGrid > button:nth-child(2)");
    expect(productCss).toContain('content:"Texto"');
  });

  it("presents both legacy video node kinds as the single Vídeo product", () => {
    expect(productCss).toContain(".canvasNode-video_animate");
    expect(productCss).toContain(".canvasNode-video_replicate");
    expect(canvas).toContain('if (node.kind === "video_animate" || node.kind === "video_replicate") return "Vídeo"');
  });
});
