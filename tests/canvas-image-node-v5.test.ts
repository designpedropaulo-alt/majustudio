import fs from "node:fs";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas image node V5 composer", () => {
  it("opens the generation composer in a predictable centered position", () => {
    expect(css).toContain(".canvasContextInspector.canvasComposerInspector.canvasV4Composer");
    expect(css).toContain("left: 50% !important");
    expect(css).toContain("bottom: 18px !important");
    expect(css).toContain("transform: translateX(-50%) !important");
  });

  it("keeps prompt, references and controls readable instead of tiny", () => {
    expect(css).toContain("min-height: 62px !important");
    expect(css).toContain("font-size: 10px !important");
    expect(css).toContain("min-height: 32px !important");
    expect(css).toContain("overflow-y: auto !important");
  });
});
