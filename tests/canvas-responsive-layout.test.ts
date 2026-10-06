import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  INITIAL_CANVAS_WORKSPACE_STATE,
  canvasWorkspaceReducer,
  nextCanvasNodePosition,
} from "../src/client/canvas-state";

describe("Canvas responsive layout contract", () => {
  it("keeps new nodes inside narrow mobile widths", () => {
    const widths = [320, 360, 390];
    for (const width of widths) {
      for (let index = 0; index < 8; index += 1) {
        const position = nextCanvasNodePosition(index, width);
        expect(position.x).toBeGreaterThanOrEqual(0);
        expect(position.x + 180).toBeLessThanOrEqual(width);
      }
    }
  });

  it("uses multiple columns as more width becomes available", () => {
    expect(nextCanvasNodePosition(1, 320).x).toBe(nextCanvasNodePosition(0, 320).x);
    expect(nextCanvasNodePosition(1, 768).x).toBeGreaterThan(nextCanvasNodePosition(0, 768).x);
    expect(nextCanvasNodePosition(3, 1440).x).toBeGreaterThan(nextCanvasNodePosition(0, 1440).x);
  });

  it("supports persisted viewport panning", () => {
    const state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, {
      type: "setViewport",
      x: 120,
      y: -80,
    });
    expect(state.viewport).toEqual({ x: 120, y: -80, zoom: 1 });
  });

  it("contains explicit desktop/tablet/mobile safeguards", () => {
    const css = fs.readFileSync("src/client/canvas.css", "utf8");
    expect(css).toContain("@media (max-width: 960px)");
    expect(css).toContain("@media (max-width: 720px)");
    expect(css).toContain("@media (max-width: 420px)");
    expect(css).toContain("grid-template-columns: repeat(3,minmax(0,1fr))");
    expect(css).toContain("grid-template-columns: repeat(2,minmax(0,1fr))");
    expect(css).toContain("touch-action: none");
    expect(css).toContain("overflow: auto");
  });
});
