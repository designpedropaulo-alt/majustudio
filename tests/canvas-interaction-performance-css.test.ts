import { describe, expect, it } from "vitest";
import fs from "node:fs";

const css = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas interaction performance layer", () => {
  it("keeps world pan and zoom on a compositor-friendly transform layer", () => {
    expect(css).toContain(".canvasPage.contextualCanvas .canvasWorld");
    expect(css).toContain("will-change:transform");
  });

  it("isolates node and group layout invalidation without paint clipping ports", () => {
    expect(css).toContain(".canvasPage.contextualCanvas .canvasNode");
    expect(css).toContain(".canvasPage.contextualCanvas .canvasGroupFrame");
    expect(css).toContain("contain:layout style");
    expect(css).not.toContain("contain:layout paint");
  });
});
