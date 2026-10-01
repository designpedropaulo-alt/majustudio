import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas product shell", () => {
  it("keeps the visible creation palette focused on four product actions", () => {
    const css = fs.readFileSync("src/client/canvas-product-shell.css", "utf8");
    expect(css).toContain(".canvasPaletteGrid button:nth-child(n+5)");
    expect(css).toContain("display:none !important");
    expect(css).toContain(".canvasPaletteGrid button:nth-child(4) strong::after");
    expect(css).toContain('content:"Vídeo"');
  });

  it("keeps connection metadata quiet until interaction", () => {
    const css = fs.readFileSync("src/client/canvas-product-shell.css", "utf8");
    expect(css).toContain(".edgeRoleButton");
    expect(css).toContain("opacity:0");
    expect(css).toContain(".canvasEdgePath.selected");
  });
});
