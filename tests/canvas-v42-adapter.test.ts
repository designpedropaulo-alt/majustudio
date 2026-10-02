import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { canvasBoardToV42, makeCanvasEdgeFromV42, makeCanvasNodeFromV42 } from "../src/client/canvas-v42/canvas-v42-adapter";

function node(id: string, kind: CanvasNode["kind"], x = 0, y = 0): CanvasNode {
  return {
    id,
    kind,
    x,
    y,
    title: kind,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "free",
  };
}

describe("Canvas v42 adapter", () => {
  it("maps real generator/result persistence into one visual v42 node", () => {
    const generator = node("g1", "image", 120, 80);
    const result = { ...node("r1", "result_image"), assetId: "asset-1", assetUrl: "/asset-1.png", assetMediaKind: "image" as const };
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 5, y: 7, zoom: .8 },
      nodes: [generator, result],
      edges: [{ id: "e1", source: "g1", target: "r1", role: "result" }],
      groups: [],
    };

    const projected = canvasBoardToV42(board);
    expect(projected.nodes).toHaveLength(1);
    expect(projected.nodes[0]).toMatchObject({ id: "g1", kind: "image", x: 120, y: 80 });
    expect(projected.nodes[0].results).toHaveLength(1);
    expect(projected.nodes[0].results[0].assetId).toBe("asset-1");
    expect(projected.edges).toHaveLength(0);
  });

  it("maps approved v42 node kinds back to existing schema kinds", () => {
    expect(makeCanvasNodeFromV42({ id: "p", kind: "prompt", x: 1, y: 2 }).kind).toBe("text");
    expect(makeCanvasNodeFromV42({ id: "m", kind: "multiref", x: 1, y: 2 }).kind).toBe("reference_batch");
    expect(makeCanvasNodeFromV42({ id: "v", kind: "video", x: 1, y: 2 }).kind).toBe("video_replicate");
  });

  it("uses the existing edge-role contract", () => {
    const prompt = makeCanvasNodeFromV42({ id: "p", kind: "prompt", x: 0, y: 0 });
    const image = makeCanvasNodeFromV42({ id: "i", kind: "image", x: 0, y: 0 });
    expect(makeCanvasEdgeFromV42({ id: "e", source: prompt, target: image }).role).toBe("prompt");
  });
});
