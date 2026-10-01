import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const cards = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
const composer = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");
const graph = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas visual coherence", () => {
  it("uses one scale for primary product cards", () => {
    expect(cards).toContain("--canvas-card-width:210px");
    expect(cards).toContain("height:148px !important");
    expect(cards).toContain("min-height:148px !important");
  });

  it("keeps the composer anchored using the same width used by CSS", () => {
    expect(canvas).toContain("const COMPOSER_W = 392");
    expect(canvas).toContain("const COMPOSER_GAP = 10");
    expect(composer).toContain("width:min(392px, calc(100vw - 96px)) !important");
  });

  it("routes backwards or tight edges around nodes instead of forcing a pinched bezier", () => {
    expect(canvas).toContain("function smoothEdgePath");
    expect(canvas).toContain("if (dx >= 56)");
    expect(canvas).toContain("const detourX = Math.max(x1, x2)");
    expect(graph).toContain("stroke-width:1.55 !important");
  });

  it("does not let the graph layer restyle card typography", () => {
    expect(graph).not.toContain(".canvasNodeHeading strong");
    expect(graph).not.toContain(".canvasCompactPrompt");
  });
});
