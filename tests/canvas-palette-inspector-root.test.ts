import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas palette and composer root fixes", () => {
  it("keeps the launcher compact under hover/open with one icon source", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain(".canvasPalette:hover");
    expect(css).toContain("max-width:52px !important");
    expect(css).toContain("button:nth-child(n+5)");
    expect(css).toContain("button::before");
    expect(css).toContain("strong::after");
    expect(css).toContain("content:none !important");
  });

  it("uses the selected-node x/y again while keeping mobile bounded", () => {
    const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");
    expect(css).toContain("right:auto !important");
    expect(css).toContain("width:min(380px, calc(100vw - 96px)) !important");
    expect(css).toContain("left:12px !important");
    expect(css).toContain("width:auto !important");
    expect(css).not.toContain("right:12px !important");
  });
});
