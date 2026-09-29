import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const inspector = readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const css = readFileSync("src/client/canvas-contextual.css", "utf8");

describe("contextual Canvas UI", () => {
  it("keeps generation nodes compact and moves heavy controls to a contextual inspector", () => {
    expect(canvas).toContain("canvasCompactSummary");
    expect(canvas).toContain("CanvasContextInspector");
    expect(css).toContain(".canvasContextInspector");
    expect(css).toContain(".canvasNode-image > .canvasNodeBody");
    expect(css).toContain("display: none");
  });

  it("supports click and drag creation from the Canvas palette", () => {
    expect(canvas).toContain("DRAG_NODE_MIME");
    expect(canvas).toContain("draggable");
    expect(canvas).toContain("onDragStart");
    expect(canvas).toContain("onDrop");
  });

  it("keeps curved semantic edges visually quiet until selected", () => {
    expect(canvas).toContain("C ${g.c1} ${g.y1}, ${g.c2} ${g.y2}");
    expect(canvas).toContain("ROLE_LABEL");
    expect(css).toContain(".edgeRoleButton.selected");
    expect(css).toContain("opacity: 0");
  });

  it("keeps image, animation and motion settings in the compact inspector", () => {
    expect(inspector).toContain("Preservação");
    expect(inspector).toContain("DNA MAJU");
    expect(inspector).toContain("Duração");
    expect(inspector).toContain("Movimento");
    expect(inspector).toContain("Orientação");
    expect(inspector).toContain("CanvasImageAnimationControl");
    expect(inspector).toContain("CanvasMotionTransferControl");
  });
});
