import { describe, expect, it } from "vitest";
import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../src/shared/canvas";
import {
  applyCanvasHistory,
  copyCanvasSelection,
  createCanvasHistory,
  deleteCanvasSelection,
  pasteCanvasSelection,
  pushCanvasHistory,
  undoCanvasHistory,
} from "../src/client/canvas-editing";
import {
  canvasGroupBounds,
  createCanvasGroup,
  moveCanvasGroup,
  renameCanvasGroup,
  ungroupCanvasGroup,
} from "../src/client/canvas-groups";

function node(id: string, x: number, y: number): CanvasNode {
  return { id, kind: "text", x, y, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" };
}

function board(): CanvasBoard {
  return {
    version: 2,
    viewport: { x: 0, y: 0, zoom: 1 },
    nodes: [node("a", 10, 20), node("b", 250, 80), node("c", 600, 200)],
    edges: [],
    groups: [],
  };
}

describe("Canvas groups foundation", () => {
  it("creates, renames, moves and ungroups a frame", () => {
    let current = createCanvasGroup(board(), ["a", "b"], "g1", "Referências");
    expect(current.groups).toEqual([{ id: "g1", name: "Referências", nodeIds: ["a", "b"] }]);

    current = renameCanvasGroup(current, "g1", "Look principal");
    expect(current.groups?.[0].name).toBe("Look principal");

    current = moveCanvasGroup(current, "g1", 20, -10);
    expect(current.nodes.find((item) => item.id === "a")).toMatchObject({ x: 30, y: 10 });
    expect(current.nodes.find((item) => item.id === "b")).toMatchObject({ x: 270, y: 70 });
    expect(current.nodes.find((item) => item.id === "c")).toMatchObject({ x: 600, y: 200 });

    current = ungroupCanvasGroup(current, "g1");
    expect(current.groups).toEqual([]);
  });

  it("derives a visual frame around group members", () => {
    const current = createCanvasGroup(board(), ["a", "b"], "g1");
    const bounds = canvasGroupBounds(current.groups![0], current, {
      a: { width: 100, height: 80 },
      b: { width: 100, height: 120 },
    });
    expect(bounds).toEqual({ x: -18, y: -36, width: 396, height: 284 });
  });

  it("persists valid groups and sanitizes invalid memberships", () => {
    const parsed = parseCanvasBoard({
      ...board(),
      groups: [
        { id: "g1", name: "Primeiro", nodeIds: ["a", "b", "missing"] },
        { id: "g2", name: "Duplicado", nodeIds: ["b", "c"] },
      ],
    });
    expect(parsed?.groups).toEqual([{ id: "g1", name: "Primeiro", nodeIds: ["a", "b"] }]);
  });

  it("keeps groups in copy/paste, delete and undo history", () => {
    const grouped = createCanvasGroup(board(), ["a", "b"], "g1", "Dupla");
    const payload = copyCanvasSelection(grouped, ["a", "b"]);
    const ids = ["na", "nb", "ng"];
    const pasted = pasteCanvasSelection(grouped, payload, () => ids.shift()!, 10);
    expect(pasted.board.groups).toHaveLength(2);
    expect(pasted.board.groups?.[1]).toMatchObject({ id: "ng", name: "Dupla", nodeIds: ["na", "nb"] });

    const deleted = deleteCanvasSelection(grouped, ["a"]);
    expect(deleted.groups).toEqual([]);

    const history0 = createCanvasHistory(board());
    const history1 = pushCanvasHistory(history0, grouped);
    const undone = undoCanvasHistory(history1);
    const restored = applyCanvasHistory(grouped, undone);
    expect(restored.groups).toEqual([]);
  });
});
