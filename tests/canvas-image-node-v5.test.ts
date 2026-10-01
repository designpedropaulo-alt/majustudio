import fs from "node:fs";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas image node V5 composer", () => {
  it("keeps the generation composer attached to the selected node position", () => {
    expect(css).toContain(".canvasContextInspector.canvasComposerInspector.canvasV4Composer");
    expect(css).toContain("Composer uses CanvasPage's inline x/y");
    expect(css).not.toContain("left: 50% !important");
    expect(css).not.toContain("translateX(-50%)");
    expect(css).toContain("transform: none !important");
  });

  it("keeps prompt, references and controls readable and compact", () => {
    expect(css).toContain("min-height: 52px !important");
    expect(css).toContain("font-size: 9px !important");
    expect(css).toContain("max-height: min(230px");
    expect(css).toContain("overflow-y: auto !important");
  });

  it("keeps quick settings from covering the Canvas", () => {
    expect(css).toContain("max-width: 310px !important");
    expect(css).toContain("max-height: 300px !important");
  });
});
