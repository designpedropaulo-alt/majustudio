import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { applyCanvasHistory, copyCanvasSelection, createCanvasHistory, deleteCanvasSelection, pasteCanvasSelection, pushCanvasHistory, undoCanvasHistory } from "../src/client/canvas-editing";
import { createCanvasGroup } from "../src/client/canvas-groups";

function node(id: string): CanvasNode {
  return { id, kind: "text", x: 0, y: 0, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" };
}

function board(): CanvasBoard {
  return { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [node("a"), node("b"), node("c")], edges: [], groups: [] };
}

describe("Canvas group editing integration", () => {
  it("copies only complete groups and remaps ids on paste", () => {
    const grouped = createCanvasGroup(board(), ["a", "b"], "g1", "Campanha");
    expect(copyCanvasSelection(grouped, ["a"]).groups).toEqual([]);
    const payload = copyCanvasSelection(grouped, ["a", "b"]);
    const values = ["a2", "b2", "g2"]; let i = 0;
    const pasted = pasteCanvasSelection(grouped, payload, () => values[i++], 0).board;
    expect(pasted.groups?.at(-1)).toEqual({ id: "g2", name: "Campanha", nodeIds: ["a2", "b2"] });
  });

  it("cleans groups when delete leaves fewer than two members", () => {
    const grouped = createCanvasGroup(board(), ["a", "b"], "g1", "Campanha");
    expect(deleteCanvasSelection(grouped, ["a"]).groups).toEqual([]);
  });

  it("includes groups in undo snapshots", () => {
    const start = board();
    const grouped = createCanvasGroup(start, ["a", "b"], "g1", "Campanha");
    const history = pushCanvasHistory(createCanvasHistory(start), grouped);
    const undone = undoCanvasHistory(history);
    expect(applyCanvasHistory(grouped, undone).groups).toEqual([]);
  });
});
