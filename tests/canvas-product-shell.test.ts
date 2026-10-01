import { describe, expect, it } from "vitest";
import fs from "node:fs";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const productCss = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
const recoveryCss = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas product shell", () => {
  it("keeps the visible creation palette structurally focused on four product actions", () => {
    expect(canvas).toContain('const PALETTE_KINDS: CanvasNodeKind[] = ["upload", "text", "image", "video_animate"]');
    expect(productCss).not.toContain(".canvasPaletteGrid > button:nth-child(n+5)");
    expect(productCss).toContain(".canvasPaletteGrid > button:nth-child(4)::after");
    expect(productCss).toContain('content:"Vídeo"');
  });

  it("keeps connection metadata quiet until interaction", () => {
    expect(recoveryCss).toContain(".contextualCanvas .edgeRoleButton");
    expect(recoveryCss).toMatch(/opacity:\s*0/);
    expect(recoveryCss).toContain(".canvasEdgePath.selected");
    expect(recoveryCss).toMatch(/opacity:\s*1/);
  });
});
