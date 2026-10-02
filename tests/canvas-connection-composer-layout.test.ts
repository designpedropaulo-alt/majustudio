import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas connection and composer layout", () => {
  const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");

  it("anchors the creation composer below the selected generator", () => {
    expect(css).toContain("anchor-name:--maju-selected-canvas-node");
    expect(css).toContain("position-anchor:--maju-selected-canvas-node");
    expect(css).toContain("left:anchor(--maju-selected-canvas-node left) !important");
    expect(css).toContain("top:calc(anchor(--maju-selected-canvas-node bottom) + 10px) !important");
  });

  it("does not show creation controls while a connection is being dragged", () => {
    expect(css).toContain(":has(.canvasEdgeDraft) .canvasComposerInspector.canvasV4Composer");
    expect(css).toContain(":has(.canvasEdgeDraft) .canvasMediaContextBar");
    expect(css).toMatch(/:has\(\.canvasEdgeDraft\)[\s\S]*display:none\s*!important/);
  });
});
