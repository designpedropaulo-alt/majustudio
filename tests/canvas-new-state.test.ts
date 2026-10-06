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

  it("uses video-specific settings without changing image settings", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "mode", value: "video" });
    state = canvasWorkspaceReducer(state, { type: "videoResolution", value: "1080p" });
    state = canvasWorkspaceReducer(state, { type: "videoDuration", value: 10 });
    state = canvasWorkspaceReducer(state, { type: "videoMovement", value: "dynamic" });
    expect(canvasSettingsSummary(state.settings)).toBe("Vídeo · 1080p · 10s · Dinâmico · x3");
    expect(state.settings.resolution).toBe("2K");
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

  it("creates generation edges, appends a result and removes connected edges with a node", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, {
      type: "addAssetNode",
      value: { id: "ref-1", type: "asset", x: 0, y: 0, assetId: "asset-1", name: "Foto", mediaKind: "image" },
    });
    state = canvasWorkspaceReducer(state, {
      type: "addGenerationNode",
      value: { id: "gen-1", type: "generation", x: 240, y: 0, prompt: "Crie", generationKind: "image", status: "queued", jobIds: [], errorCode: null },
      edges: [{ id: "edge-ref", source: "ref-1", target: "gen-1", role: "reference" }],
    });
    state = canvasWorkspaceReducer(state, {
      type: "patchGenerationNode",
      id: "gen-1",
      patch: { jobIds: ["job-1"], status: "running" },
    });
    state = canvasWorkspaceReducer(state, {
      type: "upsertResultNode",
      value: { id: "result-1", type: "result", x: 480, y: 0, resultId: "result-db-1", libraryAssetId: "library-1", name: "Resultado", mediaKind: "image", durationSeconds: null, jobId: "job-1" },
      edge: { id: "edge-result", source: "gen-1", target: "result-1", role: "result" },
    });
    expect(state.nodes).toHaveLength(3);
    expect(state.edges).toHaveLength(2);

    state = canvasWorkspaceReducer(state, { type: "removeNode", id: "gen-1" });
    expect(state.nodes.some((node) => node.id === "gen-1")).toBe(false);
    expect(state.edges).toHaveLength(0);
  });

  it("tracks generation jobs, result nodes and graph cleanup", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, {
      type: "addGenerationNode",
      value: { id: "gen", type: "generation", x: 100, y: 100, prompt: "crie", generationKind: "image", status: "queued", jobIds: [], errorCode: null },
      edges: [],
    });
    state = canvasWorkspaceReducer(state, {
      type: "patchGenerationNode",
      id: "gen",
      patch: { jobIds: ["job-1"] },
    });
    expect(state.nodes.find((node) => node.id === "gen")).toMatchObject({ jobIds: ["job-1"] });

    state = canvasWorkspaceReducer(state, {
      type: "upsertResultNode",
      value: { id: "result-node-job-1", type: "result", x: 380, y: 100, resultId: "result-job-1", libraryAssetId: "generation-job-1", name: "Resultado", mediaKind: "image", durationSeconds: null, jobId: "job-1" },
      edge: { id: "result-edge", source: "gen", target: "result-node-job-1", role: "result" },
    });
    expect(state.edges).toHaveLength(1);

    state = canvasWorkspaceReducer(state, { type: "removeNode", id: "gen" });
    expect(state.edges).toHaveLength(0);
  });

  it("clamps zoom to the supported workspace range", () => {
    expect(canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "zoom", value: 8 }).viewport.zoom).toBe(2);
    expect(canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "zoom", value: 0 }).viewport.zoom).toBe(.25);
  });
});
