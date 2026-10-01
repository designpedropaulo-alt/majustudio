import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import {
  applyCanvasHistory,
  copyCanvasSelection,
  createCanvasHistory,
  deleteCanvasSelection,
  duplicateCanvasNode,
  pasteCanvasSelection,
  pushCanvasHistory,
  redoCanvasHistory,
  undoCanvasHistory,
} from "../src/client/canvas-editing";

function node(id: string, x: number, y: number): CanvasNode {
  return {
    id,
    kind: "image",
    x,
    y,
    title: "Imagem",
    text: "teste",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
    runId: "job-old",
    runStatus: "completed",
    progress: 100,
    stage: "Concluído",
    actualCredits: 4,
  };
}

function board(): CanvasBoard {
  return {
    version: 2,
    viewport: { x: 10, y: 20, zoom: 0.8 },
    nodes: [node("a", 10, 20), node("b", 240, 20), node("c", 470, 20)],
    edges: [
      { id: "ab", source: "a", target: "b", role: "reference" },
      { id: "bc", source: "b", target: "c", role: "reference" },
    ],
  };
}

describe("Canvas editing primitives", () => {
  it("duplicates node content without reusing runtime generation state", () => {
    const duplicate = duplicateCanvasNode(node("a", 10, 20), "copy");
    expect(duplicate.id).toBe("copy");
    expect(duplicate.x).toBe(38);
    expect(duplicate.y).toBe(48);
    expect(duplicate.text).toBe("teste");
    expect(duplicate.runId).toBeUndefined();
    expect(duplicate.runStatus).toBeUndefined();
    expect(duplicate.progress).toBeUndefined();
    expect(duplicate.stage).toBeUndefined();
    expect(duplicate.actualCredits).toBeUndefined();
  });

  it("copies only selected nodes and the edges fully contained by that selection", () => {
    const payload = copyCanvasSelection(board(), ["a", "b"]);
    expect(payload.nodes.map((item) => item.id)).toEqual(["a", "b"]);
    expect(payload.edges.map((edge) => edge.id)).toEqual(["ab"]);
  });

  it("pastes a selection with fresh ids, remapped internal edges and cleared runtime state", () => {
    const source = board();
    const payload = copyCanvasSelection(source, ["a", "b"]);
    const ids = ["a2", "b2", "edge2"];
    const pasted = pasteCanvasSelection(source, payload, () => ids.shift()!, 40);
    expect(pasted.pastedNodeIds).toEqual(["a2", "b2"]);
    expect(pasted.board.nodes.at(-2)).toMatchObject({ id: "a2", x: 50, y: 60 });
    expect(pasted.board.nodes.at(-1)).toMatchObject({ id: "b2", x: 280, y: 60 });
    expect(pasted.board.nodes.at(-1)?.runId).toBeUndefined();
    expect(pasted.board.edges.at(-1)).toMatchObject({ id: "edge2", source: "a2", target: "b2", role: "reference" });
  });

  it("deletes a multi-node selection and removes every dangling edge", () => {
    const next = deleteCanvasSelection(board(), ["b", "c"]);
    expect(next.nodes.map((item) => item.id)).toEqual(["a"]);
    expect(next.edges).toEqual([]);
  });

  it("undoes and redoes graph mutations without changing the viewport", () => {
    const initial = board();
    let history = createCanvasHistory(initial);
    const changed = { ...initial, nodes: [...initial.nodes, node("d", 700, 20)] };
    history = pushCanvasHistory(history, changed);

    const undone = undoCanvasHistory(history);
    expect(applyCanvasHistory(changed, undone).nodes.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(applyCanvasHistory(changed, undone).viewport).toEqual(changed.viewport);

    const redone = redoCanvasHistory(undone);
    expect(applyCanvasHistory(initial, redone).nodes.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("caps history while clearing redo state after a new edit", () => {
    const initial = board();
    let history = createCanvasHistory(initial);
    history = pushCanvasHistory(history, { ...initial, nodes: [...initial.nodes, node("d", 700, 20)] }, 1);
    history = undoCanvasHistory(history);
    expect(history.future).toHaveLength(1);
    history = pushCanvasHistory(history, { ...initial, nodes: [node("z", 0, 0)] }, 1);
    expect(history.past).toHaveLength(1);
    expect(history.future).toHaveLength(0);
  });
});
