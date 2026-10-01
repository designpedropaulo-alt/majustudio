import fs from "node:fs";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");

describe("Canvas image node V5 composer", () => {
  it("keeps the generation composer attached to the selected node position", () => {
    expect(css).toContain(".canvasComposerInspector.canvasV4Composer");
    expect(css).toContain("position:absolute !important");
    expect(css).not.toContain("left:50% !important");
    expect(css).not.toContain("translateX(-50%)");
    expect(css).toContain("right:auto !important");
    expect(css).toContain("transform:none !important");
  });

  it("keeps prompt, references and controls readable and compact", () => {
    expect(css).toContain("min-height:48px");
    expect(css).toContain("font-size:9px");
    expect(css).toContain("max-height:190px !important");
    expect(css).toContain("overflow-y:auto");
  });

  it("keeps quick settings from covering the Canvas", () => {
    expect(css).toContain("max-width:min(270px, calc(100vw - 36px))");
    expect(css).toContain("max-height:260px");
  });
});
