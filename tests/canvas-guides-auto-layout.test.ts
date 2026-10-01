import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { autoArrangeCanvasFlow, snapCanvasDelta } from "../src/client/canvas-organize";

function node(id: string, x: number, y: number): CanvasNode {
  return {
    id,
    kind: "text",
    x,
    y,
    title: id,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
  };
}

const sizes = {
  a: { width: 100, height: 80 },
  b: { width: 100, height: 80 },
  c: { width: 100, height: 80 },
};

describe("Canvas snap guides", () => {
  it("returns a peer guide when an edge or center snaps", () => {
    const nodes = [node("a", 0, 0), node("b", 200, 100)];
    const snapped = snapCanvasDelta({
      nodes,
      movingIds: ["a"],
      origins: { a: { x: 0, y: 0 } },
      dx: 197,
      dy: 99,
      sizes,
    });

    expect(snapped.dx).toBe(200);
    expect(snapped.dy).toBe(100);
    expect(snapped.guides.some((guide) => guide.axis === "x" && guide.position === 200 && guide.source === "peer")).toBe(true);
    expect(snapped.guides.some((guide) => guide.axis === "y" && guide.position === 100 && guide.source === "peer")).toBe(true);
  });

  it("returns no guides when snap is disabled", () => {
    const snapped = snapCanvasDelta({
      nodes: [node("a", 0, 0), node("b", 200, 100)],
      movingIds: ["a"],
      origins: { a: { x: 0, y: 0 } },
      dx: 197,
      dy: 99,
      sizes,
      disabled: true,
    });
    expect(snapped).toEqual({ dx: 197, dy: 99, guides: [] });
  });
});

describe("Canvas automatic flow layout", () => {
  it("places connected nodes in left-to-right graph levels", () => {
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [node("a", 20, 30), node("b", 50, 400), node("c", 500, 50)],
      edges: [
        { id: "e1", source: "a", target: "b", role: "prompt" },
        { id: "e2", source: "b", target: "c", role: "prompt" },
      ],
    };

    const arranged = autoArrangeCanvasFlow(board, sizes);
    const a = arranged.nodes.find((item) => item.id === "a")!;
    const b = arranged.nodes.find((item) => item.id === "b")!;
    const c = arranged.nodes.find((item) => item.id === "c")!;

    expect(a.x).toBe(20);
    expect(b.x).toBeGreaterThan(a.x);
    expect(c.x).toBeGreaterThan(b.x);
    expect(a.y).toBe(30);
    expect(b.y).toBe(30);
    expect(c.y).toBe(30);
  });

  it("only rearranges the selected subset when ids are supplied", () => {
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [node("a", 0, 0), node("b", 200, 200), node("c", 900, 900)],
      edges: [{ id: "e1", source: "a", target: "b", role: "prompt" }],
    };

    const arranged = autoArrangeCanvasFlow(board, sizes, ["a", "b"]);
    expect(arranged.nodes.find((item) => item.id === "c")?.x).toBe(900);
    expect(arranged.nodes.find((item) => item.id === "c")?.y).toBe(900);
  });
});
