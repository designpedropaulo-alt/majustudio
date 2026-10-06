import fs from "node:fs";
import { describe, expect, it } from "vitest";

const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
const keyboard = fs.readFileSync("src/client/canvas-v42/croqui/keyboard-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");

describe("v42 canvas keyboard shortcuts", () => {
  it("exposes canonical selected node ids for persisted deletion", () => {
    expect(exposure).toContain("getSelectedNodeIds()");
    expect(exposure).toContain("[...selectedNodes]");
  });

  it("closes transient canvas UI with Escape", () => {
    expect(keyboard).toContain('event.key === "Escape"');
    expect(keyboard).toContain("closeCanonicalSettings()");
    expect(keyboard).toContain("croqui.closeManualComposer()");
    expect(keyboard).toContain('document.getElementById("closeSel")');
    expect(keyboard).toContain('classList.remove("menuOpen")');
    expect(settings).toContain("export function closeCanonicalSettings()");
  });

  it("deletes selected nodes and attached edges with Delete or Backspace", () => {
    expect(keyboard).toContain('event.key !== "Delete" && event.key !== "Backspace"');
    expect(keyboard).toContain("croqui.getSelectedNodeIds()");
    expect(keyboard).toContain("nodes: current.nodes.filter");
    expect(keyboard).toContain("edges: current.edges.filter");
    expect(keyboard).toContain("runtime.saveSnapshot(snapshot)");
    expect(keyboard).toContain("isEditableTarget(event.target)");
  });

  it("binds shortcuts from the connected runtime orchestrator", () => {
    expect(runtime).toContain('from "./keyboard-runtime"');
    expect(runtime).toContain("bindCanvasKeyboardShortcuts");
  });
});
