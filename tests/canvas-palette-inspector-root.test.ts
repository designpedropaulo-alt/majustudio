import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas palette and composer root fixes", () => {
  it("keeps the launcher compact under hover/open with one icon source", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(css).toContain(".canvasPalette:hover");
    expect(css).toContain("max-width:56px !important");
    expect(css).not.toContain("button:nth-child(n+5)");
    expect(css).toContain("button::before");
    expect(css).toContain("strong::after");
    expect(css).toContain("content:none !important");
    expect(canvas).toContain('const PALETTE_KINDS: CanvasNodeKind[] = ["upload", "text", "image", "video_animate"]');
  });

  it("uses selected-node geometry and the real composer width while keeping mobile bounded", () => {
    const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(css).toContain("right:auto !important");
    expect(css).toContain("width:min(392px, calc(100vw - 96px)) !important");
    expect(css).toContain("left:12px !important");
    expect(css).toContain("width:calc(100vw - 24px) !important");
    expect(css).not.toContain("right:12px !important");
    expect(canvas).toContain("const COMPOSER_W = 392");
    expect(canvas).toContain("rightSpace < COMPOSER_W");
  });
});
