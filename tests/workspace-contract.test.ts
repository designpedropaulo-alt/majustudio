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
