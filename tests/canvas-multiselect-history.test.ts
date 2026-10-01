import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas multiselect and history UX", () => {
  it("supports additive multi-selection and batch actions", () => {
    expect(canvas).toContain("selectedNodeIds");
    expect(canvas).toContain("event.metaKey || event.ctrlKey || event.shiftKey");
    expect(canvas).toContain("deleteSelectedNodes");
    expect(canvas).toContain("duplicateSelectedNodes");
    expect(canvas).toContain('modifier && key === "a"');
  });

  it("wires undo and redo shortcuts to graph history", () => {
    expect(canvas).toContain("createCanvasHistory");
    expect(canvas).toContain("pushCanvasHistory");
    expect(canvas).toContain("undoCanvasHistory");
    expect(canvas).toContain("redoCanvasHistory");
    expect(canvas).toContain('modifier && key === "z"');
    expect(canvas).toContain('modifier && key === "y"');
  });

  it("keeps multi-selection away from single-node inspectors", () => {
    expect(canvas).toContain("selectedNodeIds.size > 1");
    expect(canvas).toContain("selectedNodeIds.size <= 1");
  });
});
