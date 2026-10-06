import { describe, expect, it } from "vitest";
import {
  INITIAL_CANVAS_WORKSPACE_STATE,
  canvasSettingsSummary,
  canvasWorkspaceReducer,
} from "../src/client/canvas-state";

describe("new Canvas workspace state", () => {
  it("starts with the approved creation defaults", () => {
    expect(canvasSettingsSummary(INITIAL_CANVAS_WORKSPACE_STATE.settings)).toBe("Imagem · 1:1 · 2K · x3");
  });

  it("updates settings without DOM listeners", () => {
    let state = INITIAL_CANVAS_WORKSPACE_STATE;
    state = canvasWorkspaceReducer(state, { type: "ratio", value: "9:16" });
    state = canvasWorkspaceReducer(state, { type: "resolution", value: "4K" });
    state = canvasWorkspaceReducer(state, { type: "quantity", value: 1 });
    expect(canvasSettingsSummary(state.settings)).toBe("Imagem · 9:16 · 4K · x1");
  });

  it("adds, moves and removes a real resource node", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, {
      type: "addAssetNode",
      value: { id: "node-1", type: "asset", x: 20, y: 30, assetId: "asset-1", name: "Foto", mediaKind: "image" },
    });
    expect(state.nodes).toHaveLength(1);

    state = canvasWorkspaceReducer(state, { type: "moveNode", id: "node-1", x: 140, y: 160 });
    expect(state.nodes[0]).toMatchObject({ x: 140, y: 160 });

    state = canvasWorkspaceReducer(state, { type: "removeNode", id: "node-1" });
    expect(state.nodes).toHaveLength(0);
  });

  it("clamps zoom to the supported workspace range", () => {
    expect(canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "zoom", value: 8 }).viewport.zoom).toBe(2);
    expect(canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "zoom", value: 0 }).viewport.zoom).toBe(.25);
  });
});
