import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { coalesceLegacyCanvasResults } from "../src/client/canvas-inline-results";

function node(id: string, kind: CanvasNode["kind"], x: number): CanvasNode {
  return {
    id, kind, x, y: 20, title: kind, text: "",
    composition: "free", clothes: "free", scene: "free", identity: "maju",
  };
}

describe("inline Canvas generation results", () => {
  it("folds a legacy image result into its generator and rewires downstream edges", () => {
    const source = node("image-1", "image", 10);
    const result = {
      ...node("result-1", "result_image", 300),
      assetId: "asset-result",
      assetUrl: "/api/generation-results/asset-result/media",
      assetMediaKind: "image" as const,
      runId: "job-1",
      runStatus: "completed" as const,
      progress: 100,
      actualCredits: 1.31,
      stage: "Concluído",
    };
    const video = node("video-1", "video_animate", 620);
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [source, result, video],
      edges: [
        { id: "result-edge", source: source.id, target: result.id, role: "result" },
        { id: "animate-edge", source: result.id, target: video.id, role: "anchor" },
      ],
      groups: [{ id: "g", name: "Fluxo", nodeIds: [source.id, result.id, video.id] }],
    };

    const next = coalesceLegacyCanvasResults(board);
    expect(next.nodes.map((item) => item.id)).toEqual(["image-1", "video-1"]);
    expect(next.nodes[0]).toMatchObject({ assetId: "asset-result", assetMediaKind: "image", runId: "job-1", actualCredits: 1.31 });
    expect(next.edges).toEqual([{ id: "animate-edge", source: "image-1", target: "video-1", role: "anchor" }]);
    expect(next.groups?.[0]?.nodeIds).toEqual(["image-1", "video-1"]);
  });

  it("leaves boards without legacy result edges untouched", () => {
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [node("image-1", "image", 10)],
      edges: [],
      groups: [],
    };
    expect(coalesceLegacyCanvasResults(board)).toBe(board);
  });
});
