import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { nudgeCanvasSelection, organizeCanvasSelection, snapCanvasDelta } from "../src/client/canvas-organize";

function node(id: string, x: number, y: number): CanvasNode {
  return { id, kind: "text", x, y, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" };
}

function board(nodes: CanvasNode[]): CanvasBoard {
  return { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes, edges: [] };
}

const sizes = {
  a: { width: 100, height: 80 },
  b: { width: 100, height: 80 },
  c: { width: 100, height: 80 },
};

describe("Canvas organization", () => {
  it("aligns selected nodes while preserving unselected nodes", () => {
    const input = board([node("a", 10, 20), node("b", 80, 100), node("c", 300, 400)]);
    const output = organizeCanvasSelection(input, ["a", "b"], sizes, "align-left");
    expect(output.nodes.find((item) => item.id === "a")?.x).toBe(10);
    expect(output.nodes.find((item) => item.id === "b")?.x).toBe(10);
    expect(output.nodes.find((item) => item.id === "c")?.x).toBe(300);
  });

  it("distributes three nodes horizontally between the outer bounds", () => {
    const input = board([node("a", 0, 0), node("b", 130, 0), node("c", 400, 0)]);
    const output = organizeCanvasSelection(input, ["a", "b", "c"], sizes, "distribute-horizontal");
    expect(output.nodes.find((item) => item.id === "a")?.x).toBe(0);
    expect(output.nodes.find((item) => item.id === "b")?.x).toBe(200);
    expect(output.nodes.find((item) => item.id === "c")?.x).toBe(400);
  });

  it("nudges a selection without moving other nodes", () => {
    const input = board([node("a", 10, 20), node("b", 30, 40)]);
    const output = nudgeCanvasSelection(input, ["a"], 10, -1);
    expect(output.nodes.find((item) => item.id === "a")).toMatchObject({ x: 20, y: 19 });
    expect(output.nodes.find((item) => item.id === "b")).toMatchObject({ x: 30, y: 40 });
  });

  it("prefers peer alignment and can disable snap", () => {
    const nodes = [node("a", 0, 0), node("b", 205, 100)];
    const origins = { a: { x: 0, y: 0 } };
    const snapped = snapCanvasDelta({ nodes, movingIds: ["a"], origins, dx: 101, dy: 97, sizes, threshold: 7 });
    expect(snapped.dx).toBe(105);
    expect(snapped.dy).toBe(100);
    expect(snapped.guides.length).toBeGreaterThan(0);
    expect(snapCanvasDelta({ nodes, movingIds: ["a"], origins, dx: 101, dy: 97, sizes, disabled: true })).toEqual({ dx: 101, dy: 97, guides: [] });
  });
});
