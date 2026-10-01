import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { parseCanvasBoard } from "../src/shared/canvas";
import { applyCanvasHistory, copyCanvasSelection, createCanvasHistory, deleteCanvasSelection, pasteCanvasSelection, pushCanvasHistory, undoCanvasHistory } from "../src/client/canvas-editing";
import { createCanvasGroup } from "../src/client/canvas-groups";

function node(id: string, x: number): CanvasNode {
  return { id, kind: "text", x, y: 0, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" };
}

function baseBoard(): CanvasBoard {
  return { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [node("a", 0), node("b", 100), node("c", 200)], edges: [], groups: [] };
}

describe("Canvas group persistence", () => {
  it("round-trips valid groups through the board parser", () => {
    const grouped = createCanvasGroup(baseBoard(), ["a", "b"], "g1", "Campanha");
    expect(parseCanvasBoard(JSON.parse(JSON.stringify(grouped)))?.groups).toEqual([{ id: "g1", name: "Campanha", nodeIds: ["a", "b"] }]);
  });

  it("copies and pastes a complete group with remapped ids", () => {
    const grouped = createCanvasGroup(baseBoard(), ["a", "b"], "g1", "Campanha");
    const payload = copyCanvasSelection(grouped, ["a", "b"]);
    const ids = ["a2", "b2", "g2"]; let index = 0;
    const pasted = pasteCanvasSelection(grouped, payload, () => ids[index++], 20).board;
    expect(pasted.groups?.at(-1)).toEqual({ id: "g2", name: "Campanha", nodeIds: ["a2", "b2"] });
  });

  it("removes invalid groups after deleting group members", () => {
    const grouped = createCanvasGroup(baseBoard(), ["a", "b"], "g1", "Campanha");
    expect(deleteCanvasSelection(grouped, ["a"]).groups).toEqual([]);
  });

  it("restores groups with undo history", () => {
    const start = baseBoard();
    const grouped = createCanvasGroup(start, ["a", "b"], "g1", "Campanha");
    const history = pushCanvasHistory(createCanvasHistory(start), grouped);
    const undone = undoCanvasHistory(history);
    expect(applyCanvasHistory(grouped, undone).groups).toEqual([]);
  });
});
