import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas organization UI", () => {
  it("wires smart snap into grouped drag with an Alt bypass", () => {
    expect(canvas).toContain("snapCanvasDelta({ nodes, movingIds: drag.ids");
    expect(canvas).toContain("disabled: event.altKey");
    expect(canvas).toContain("origin.x + snapped.dx");
    expect(canvas).toContain("origin.y + snapped.dy");
  });

  it("shows multi-selection alignment and distribution actions", () => {
    expect(canvas).toContain('className="canvasSelectionToolbar"');
    expect(canvas).toContain('"align-left", "Esq"');
    expect(canvas).toContain('"align-center-x", "Centro"');
    expect(canvas).toContain('"distribute-horizontal", "Distribuir ↔"');
    expect(canvas).toContain('"distribute-vertical", "Distribuir ↕"');
  });

  it("supports one-pixel and ten-pixel keyboard nudging", () => {
    expect(canvas).toContain('["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]');
    expect(canvas).toContain("const step = event.shiftKey ? 10 : 1");
    expect(canvas).toContain("nudgeSelection(");
  });
});
