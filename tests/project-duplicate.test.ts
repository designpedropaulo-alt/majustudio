import { describe, expect, it } from "vitest";
import { duplicateProjectName, remapDuplicatedBoard } from "../src/server/project-duplicate";
import type { CanvasBoard } from "../src/shared/canvas";

describe("project duplication", () => {
  it("creates a bounded copy name", () => {
    expect(duplicateProjectName("Editorial Outono")).toBe("Editorial Outono — cópia");
    expect(duplicateProjectName("x".repeat(100)).length).toBeLessThanOrEqual(80);
  });

  it("remaps project media while preserving graph structure and clearing runtime state", () => {
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 10, y: 20, zoom: .8 },
      nodes: [
        {
          id: "upload-node", kind: "upload", x: 1, y: 2, title: "Upload", text: "",
          composition: "free", clothes: "free", scene: "free", identity: "maju",
          assetId: "upload-old", assetUrl: "/api/assets/upload-old/content", assetMediaKind: "video",
          videoPosterAssetId: "poster-old", videoPosterUrl: "/api/assets/poster-old/content",
          runId: "run-old", runStatus: "completed", progress: 100, actualCredits: 9, stage: "Concluído",
        },
        {
          id: "result-node", kind: "result_image", x: 4, y: 5, title: "Resultado", text: "",
          composition: "free", clothes: "free", scene: "free", identity: "maju",
          assetId: "result-old", assetUrl: "/api/generation-results/result-old/media", assetMediaKind: "image",
          referenceItems: [{ id: "ref", name: "Ref", assetId: "upload-old", assetUrl: "/api/assets/upload-old/content", role: "reference", instruction: "" }],
          resultItems: [{ id: "r", assetId: "result-old", assetUrl: "/api/generation-results/result-old/media" }],
          promptMentions: [{ sourceNodeId: "upload-node", sourceKind: "upload", role: "reference", label: "Upload", assetId: "upload-old" }],
        },
      ],
      edges: [{ id: "edge", source: "upload-node", target: "result-node", role: "reference" }],
      groups: [{ id: "group", name: "Grupo", nodeIds: ["upload-node", "result-node"] }],
    };

    const copied = remapDuplicatedBoard(board, new Map([
      ["upload-old", "upload-new"],
      ["poster-old", "poster-new"],
      ["result-old", "result-new"],
    ]));

    expect(copied.viewport).toEqual(board.viewport);
    expect(copied.edges).toEqual(board.edges);
    expect(copied.groups).toEqual(board.groups);
    expect(copied.nodes[0]).toMatchObject({
      assetId: "upload-new",
      assetUrl: "/api/assets/upload-new/content",
      videoPosterAssetId: "poster-new",
      videoPosterUrl: "/api/assets/poster-new/content",
    });
    expect(copied.nodes[0].runId).toBeUndefined();
    expect(copied.nodes[0].runStatus).toBeUndefined();
    expect(copied.nodes[0].progress).toBeUndefined();
    expect(copied.nodes[0].actualCredits).toBeUndefined();
    expect(copied.nodes[0].stage).toBeUndefined();
    expect(copied.nodes[1].assetId).toBe("result-new");
    expect(copied.nodes[1].referenceItems?.[0].assetId).toBe("upload-new");
    expect(copied.nodes[1].resultItems?.[0].assetId).toBe("result-new");
    expect(copied.nodes[1].promptMentions?.[0].assetId).toBe("upload-new");
  });
});
