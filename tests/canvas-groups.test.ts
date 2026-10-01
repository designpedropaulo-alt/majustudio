import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { canvasGroupBounds, createCanvasGroup, moveCanvasGroup, renameCanvasGroup, ungroupCanvasGroup } from "../src/client/canvas-groups";

function node(id: string, x: number, y: number): CanvasNode {
  return { id, kind: "text", x, y, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" };
}

function board(nodes: CanvasNode[]): CanvasBoard {
  return { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes, edges: [], groups: [] };
}

const sizes = {
  a: { width: 100, height: 80 },
  b: { width: 120, height: 90 },
  c: { width: 100, height: 80 },
};

describe("Canvas groups", () => {
  it("creates a named group from selected nodes", () => {
    const input = board([node("a", 20, 30), node("b", 180, 70), node("c", 500, 500)]);
    const output = createCanvasGroup(input, ["a", "b"], "group-1", "Referências");
    expect(output.groups).toEqual([{ id: "group-1", name: "Referências", nodeIds: ["a", "b"] }]);
  });

  it("moves all group members and computes its visual frame", () => {
    const grouped = createCanvasGroup(board([node("a", 20, 30), node("b", 180, 70)]), ["a", "b"], "group-1", "Grupo");
    const group = grouped.groups![0];
    expect(canvasGroupBounds(group, grouped, sizes, 20)).toEqual({ x: 0, y: -18, width: 320, height: 198 });
    const moved = moveCanvasGroup(grouped, "group-1", 40, -10);
    expect(moved.nodes.find((item) => item.id === "a")).toMatchObject({ x: 60, y: 20 });
    expect(moved.nodes.find((item) => item.id === "b")).toMatchObject({ x: 220, y: 60 });
  });

  it("renames and ungroups without changing the nodes", () => {
    const grouped = createCanvasGroup(board([node("a", 0, 0), node("b", 100, 0)]), ["a", "b"], "group-1", "Grupo");
    const renamed = renameCanvasGroup(grouped, "group-1", "Campanha");
    expect(renamed.groups?.[0]?.name).toBe("Campanha");
    const ungrouped = ungroupCanvasGroup(renamed, "group-1");
    expect(ungrouped.groups).toEqual([]);
    expect(ungrouped.nodes).toEqual(grouped.nodes);
  });

  it("removes selected members from older groups when regrouping", () => {
    const input: CanvasBoard = {
      ...board([node("a", 0, 0), node("b", 100, 0), node("c", 200, 0)]),
      groups: [{ id: "old", name: "Antigo", nodeIds: ["a", "b", "c"] }],
    };
    const output = createCanvasGroup(input, ["a", "b"], "new", "Novo");
    expect(output.groups).toEqual([{ id: "new", name: "Novo", nodeIds: ["a", "b"] }]);
  });
});
