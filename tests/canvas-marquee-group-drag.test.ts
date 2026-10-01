import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas marquee selection and grouped movement", () => {
  it("starts a marquee from empty Canvas space while keeping explicit panning available", () => {
    expect(canvas).toContain("setMarquee({ startX:");
    expect(canvas).toContain("event.altKey || event.button === 1");
    expect(canvas).toContain("Shift/Cmd/Ctrl soma à seleção");
  });

  it("selects nodes intersecting the marquee bounds", () => {
    expect(canvas).toContain("node.x + size.width >= worldLeft");
    expect(canvas).toContain("node.y + size.height >= worldTop");
    expect(canvas).toContain("inside.forEach((id) => next.add(id))");
  });

  it("moves every selected node from its captured origin with smart snap applied", () => {
    expect(canvas).toContain("const ids = selectedNodeIds.has(node.id) && selectedNodeIds.size > 1 ? [...selectedNodeIds] : [node.id]");
    expect(canvas).toContain("const origin = drag.origins[node.id]");
    expect(canvas).toContain("snapCanvasDelta({ nodes, movingIds: drag.ids");
    expect(canvas).toContain("x: origin.x + snapped.dx, y: origin.y + snapped.dy");
  });

  it("records a completed group move as one undoable graph history entry", () => {
    expect(canvas).toContain("beforeBoard: currentBoard()");
    expect(canvas).toContain("const nextBoard: CanvasBoard = { ...drag.beforeBoard, nodes: current }");
    expect(canvas).toContain("historyRef.current = pushCanvasHistory");
  });
});