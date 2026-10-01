import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas product shell", () => {
  it("keeps the visible creation palette focused on four product actions", () => {
    const css = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
    expect(css).toContain(".canvasPaletteGrid button:nth-child(-n+4)");
    expect(css).toContain("display: none !important");
    expect(css).toContain("display: flex !important");
    expect(css).toContain(".canvasPaletteGrid button:nth-child(4) strong::after");
    expect(css).toContain('content: "Vídeo"');
  });

  it("keeps connection metadata quiet until interaction", () => {
    const css = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
    expect(css).toContain(".contextualCanvas .edgeRoleButton");
    expect(css).toContain("opacity: 0");
    expect(css).toContain(".canvasEdgePath.selected");
    expect(css).toContain("opacity: 1");
  });
});
