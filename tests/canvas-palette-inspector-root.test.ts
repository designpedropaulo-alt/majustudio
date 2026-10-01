import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas palette and composer root fixes", () => {
  it("keeps the launcher compact under hover/open and suppresses the legacy duplicate glyph", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain(".canvasPalette:hover");
    expect(css).toContain("max-width:54px !important");
    expect(css).toContain("button:nth-child(n+5)");
    expect(css).toContain("strong::after");
    expect(css).toContain("content:none !important");
  });

  it("keeps the V4 composer inside the viewport instead of trusting the stale node-side width calculation", () => {
    const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");
    expect(css).toContain("left:auto !important");
    expect(css).toContain("right:12px !important");
    expect(css).toContain("left:12px !important");
    expect(css).toContain("width:auto !important");
  });
});
