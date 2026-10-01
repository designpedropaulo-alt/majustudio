import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas visual ownership", () => {
  const studio = fs.readFileSync("src/client/canvas-v4-studio.css", "utf8");
  const cards = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
  const graph = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

  it("keeps V4 studio scoped to the composer instead of restyling the Canvas shell", () => {
    expect(studio).toContain(".canvasComposerInspector.canvasV4Composer");
    expect(studio).toContain(".canvasV4ControlsRow");
    expect(studio).not.toContain(".canvasPalette");
    expect(studio).not.toContain(".canvasNode-image");
    expect(studio).not.toContain(".canvasPort");
    expect(studio).not.toContain(".canvasEdgePath");
  });

  it("has one final owner for cards/launcher and one for graph rendering", () => {
    expect(cards).toContain("Canonical product-card + launcher layer");
    expect(cards).toContain(".canvasPaletteGrid");
    expect(cards).not.toContain(".canvasEdgePath");
    expect(graph).toContain("Final graph + overlay ownership");
    expect(graph).toContain("This layer owns menus, ports and edges only");
    expect(graph).not.toContain(".canvasNodeHeading strong");
    expect(graph).toMatch(/stroke-dasharray\s*:\s*none\s*!important/);
    expect(graph).not.toMatch(/vector-effect\s*:\s*non-scaling-stroke/);
  });
});
