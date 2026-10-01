import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas four product palette", () => {
  it("keeps the legacy execution kinds available internally for saved boards", () => {
    expect(canvas).toContain('video_replicate: "Replicar movimento"');
    expect(canvas).toContain('video_animate: "Animar imagem"');
    expect(canvas).toContain('kind === "video_replicate"');
    expect(canvas).toContain('kind === "video_animate"');
  });

  it("exposes only the first four product entries for new creation", () => {
    expect(recovery).toContain(".canvasPaletteGrid button:nth-child(-n+4)");
    expect(recovery).toContain("display: flex !important");
    expect(recovery).toContain("content: \"Vídeo\"");
    expect(recovery).toContain("Geração e movimento");
  });

  it("restores Texto even though the older V3 layer hid it", () => {
    expect(recovery).toContain(".canvasPaletteGrid button:nth-child(2)");
  });

  it("presents legacy video action nodes as the single Vídeo product", () => {
    expect(recovery).toContain(".canvasNode-video_animate .canvasNodeHeading strong");
    expect(recovery).toContain(".canvasNode-video_replicate .canvasNodeHeading strong");
  });
});
