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

  it("shows Motion Control resolution instead of stale animation resolution when a video is connected", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "mode", value: "video" });
    state = canvasWorkspaceReducer(state, { type: "videoModel", value: "seedance-2.5-preview" });
    expect(state.settings.video.resolution).toBe("480p");
    state = canvasWorkspaceReducer(state, { type: "motionResolution", value: "1080p" });
    expect(canvasSettingsSummary(state.settings, true)).toBe("Motion · 1080p · x3");
    expect(canvasSettingsSummary(state.settings, false)).toContain("480p");
  });

  it("restores provider-backed image settings and auto ratio constraints", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "imageModel", value: "gpt-image-2.5-sunburst" });
    state = canvasWorkspaceReducer(state, { type: "imageQuality", value: "high" });
    state = canvasWorkspaceReducer(state, { type: "ratio", value: "auto" });
    expect(state.settings.image).toEqual({ model: "gpt-image-2.5-sunburst", quality: "high" });
    expect(state.settings.resolution).toBe("1K");

    state = canvasWorkspaceReducer(state, { type: "resolution", value: "2K" });
    expect(state.settings.ratio).toBe("1:1");
  });

  it("switches animation models to supported resolution and duration ranges", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, { type: "mode", value: "video" });
    state = canvasWorkspaceReducer(state, { type: "videoModel", value: "seedance-2.5-preview" });
    expect(state.settings.video.resolution).toBe("480p");
    state = canvasWorkspaceReducer(state, { type: "videoDuration", value: 30 });
    expect(state.settings.video.durationSeconds).toBe(30);
    state = canvasWorkspaceReducer(state, { type: "motionResolution", value: "1080p" });
    state = canvasWorkspaceReducer(state, { type: "motionOrientation", value: "image" });
    expect(state.settings.video.motionResolution).toBe("1080p");
    expect(state.settings.video.characterOrientation).toBe("image");
  });

  it("adds, moves and removes a real resource node", () => {
    let state = canvasWorkspaceReducer(INITIAL_CANVAS_WORKSPACE_STATE, {
      type: "addAssetNode",
      value: { id: "node-1", type: "asset", x: 20, y: 30, assetId: "asset-1", name: "Foto", mediaKind: "image", durationSeconds: null },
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
      value: { id: "ref-1", type: "asset", x: 0, y: 0, assetId: "asset-1", name: "Foto", mediaKind: "image", durationSeconds: null },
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
