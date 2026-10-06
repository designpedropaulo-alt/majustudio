import { describe, expect, it } from "vitest";
import { EMPTY_WORKSPACE_SNAPSHOT, normalizeWorkspaceSnapshot } from "../src/shared/workspace";

describe("workspace snapshot contract", () => {
  it("accepts the empty v1 workspace", () => {
    expect(normalizeWorkspaceSnapshot(EMPTY_WORKSPACE_SNAPSHOT)).toEqual(EMPTY_WORKSPACE_SNAPSHOT);
  });

  it("accepts real asset and DNA nodes", () => {
    const snapshot = {
      ...EMPTY_WORKSPACE_SNAPSHOT,
      nodes: [
        { id: "asset-1", type: "asset", x: 120, y: 80, assetId: "lib-1", name: "Referência", mediaKind: "image" },
        { id: "dna-1", type: "dna", x: 420, y: 80, profileId: "maju", name: "MAJU", identityBoardAssetId: "board-1" },
      ],
    };
    expect(normalizeWorkspaceSnapshot(snapshot)?.nodes).toHaveLength(2);
  });

  it("keeps older v1 snapshots compatible when edges are absent", () => {
    const legacy = {
      version: 1,
      prompt: "",
      settings: { mode: "image", ratio: "1:1", resolution: "2K", quantity: 3 },
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [],
    };
    expect(normalizeWorkspaceSnapshot(legacy)?.edges).toEqual([]);
  });

  it("accepts generation, result nodes and valid edges", () => {
    const snapshot = {
      ...EMPTY_WORKSPACE_SNAPSHOT,
      nodes: [
        { id: "ref-1", type: "asset", x: 0, y: 0, assetId: "asset-1", name: "Foto", mediaKind: "image" },
        { id: "gen-1", type: "generation", x: 240, y: 0, prompt: "Crie uma imagem", status: "queued", jobIds: ["job-1"], errorCode: null },
        { id: "result-1", type: "result", x: 480, y: 0, resultId: "result-db-1", libraryAssetId: "library-1", name: "Resultado", mediaKind: "image", jobId: "job-1" },
      ],
      edges: [
        { id: "edge-1", source: "ref-1", target: "gen-1", role: "reference" },
        { id: "edge-2", source: "gen-1", target: "result-1", role: "result" },
      ],
    };
    const normalized = normalizeWorkspaceSnapshot(snapshot);
    expect(normalized?.nodes).toHaveLength(3);
    expect(normalized?.edges).toHaveLength(2);
  });

  it("accepts generation/result nodes with real graph edges", () => {
    const snapshot = {
      ...EMPTY_WORKSPACE_SNAPSHOT,
      nodes: [
        { id: "asset-1", type: "asset", x: 20, y: 30, assetId: "lib-1", name: "Ref", mediaKind: "image" },
        { id: "gen-1", type: "generation", x: 280, y: 30, prompt: "crie", status: "running", jobIds: ["job-1"], errorCode: null },
        { id: "result-node-job-1", type: "result", x: 560, y: 30, resultId: "result-job-1", libraryAssetId: "generation-job-1", name: "Resultado", mediaKind: "image", jobId: "job-1" },
      ],
      edges: [
        { id: "e1", source: "asset-1", target: "gen-1", role: "reference" },
        { id: "e2", source: "gen-1", target: "result-node-job-1", role: "result" },
      ],
    };
    const normalized = normalizeWorkspaceSnapshot(snapshot);
    expect(normalized?.nodes).toHaveLength(3);
    expect(normalized?.edges).toHaveLength(2);
  });

  it("keeps old v1 snapshots compatible when edges are absent", () => {
    const legacyShape = { ...EMPTY_WORKSPACE_SNAPSHOT } as Record<string, unknown>;
    delete legacyShape.edges;
    expect(normalizeWorkspaceSnapshot(legacyShape)?.edges).toEqual([]);
  });

  it("rejects duplicate node ids and unknown structures", () => {
    expect(normalizeWorkspaceSnapshot({ ...EMPTY_WORKSPACE_SNAPSHOT, version: 2 })).toBeNull();
    expect(normalizeWorkspaceSnapshot({
      ...EMPTY_WORKSPACE_SNAPSHOT,
      nodes: [
        { id: "same", type: "asset", x: 0, y: 0, assetId: "a", name: "A", mediaKind: "image" },
        { id: "same", type: "dna", x: 0, y: 0, profileId: "maju", name: "MAJU", identityBoardAssetId: null },
      ],
    })).toBeNull();
  });
});
