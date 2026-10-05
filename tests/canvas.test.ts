import { describe, expect, it } from "vitest";
import {
  canConnectCanvasNodes,
  defaultCanvasEdgeRole,
  defaultCanvasEdgeRoleForNodes,
  parseCanvasBoard,
  type CanvasBoard,
  type CanvasNode,
} from "../src/shared/canvas";

function node(id: string, kind: CanvasNode["kind"]): CanvasNode {
  return { id, kind, x: 0, y: 0, title: kind, text: "", composition: "free", clothes: "free", scene: "free", identity: "maju" };
}

describe("Canvas V2 contract", () => {
  it("allows approved image and batch connections", () => {
    expect(canConnectCanvasNodes("text", "image")).toBe(true);
    expect(canConnectCanvasNodes("upload", "image")).toBe(true);
    expect(canConnectCanvasNodes("dna", "image")).toBe(true);
    expect(canConnectCanvasNodes("reference_batch", "image")).toBe(true);
    expect(canConnectCanvasNodes("result_batch", "image")).toBe(true);
  });

  it("separates replicate and animate video flows", () => {
    expect(canConnectCanvasNodes("upload", "video_replicate")).toBe(true);
    expect(canConnectCanvasNodes("result_video", "video_replicate")).toBe(true);
    expect(canConnectCanvasNodes("image", "video_animate")).toBe(true);
    expect(canConnectCanvasNodes("result_image", "video_animate")).toBe(true);
    expect(canConnectCanvasNodes("reference_batch", "video_animate")).toBe(false);
  });

  it("assigns semantic default roles", () => {
    expect(defaultCanvasEdgeRole("text", "image")).toBe("prompt");
    expect(defaultCanvasEdgeRole("dna", "image")).toBe("identity");
    expect(defaultCanvasEdgeRole("reference_batch", "image")).toBe("batch");
    expect(defaultCanvasEdgeRole("result_image", "video_animate")).toBe("anchor");
    expect(defaultCanvasEdgeRole("upload", "video_replicate")).toBe("source");
  });

  it("uses the real upload media kind for video roles", () => {
    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "image" }, { kind: "video_replicate" })).toBe("anchor");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "video" }, { kind: "video_replicate" })).toBe("source");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "result_video", assetMediaKind: "video" }, { kind: "video_replicate" })).toBe("source");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "text", assetMediaKind: undefined }, { kind: "video_replicate" })).toBe("prompt");
  });

  it("repairs legacy upload roles when a board is parsed", () => {
    const imageUpload = { ...node("photo", "upload"), assetId: "asset-photo", assetUrl: "/photo.jpg", assetMediaKind: "image" as const };
    const videoUpload = { ...node("motion", "upload"), assetId: "asset-video", assetUrl: "/motion.mp4", assetMediaKind: "video" as const };
    const video = node("video", "video_replicate");
    const board = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 0.8 },
      nodes: [imageUpload, videoUpload, video],
      edges: [
        { id: "e1", source: "photo", target: "video", role: "source" },
        { id: "e2", source: "motion", target: "video", role: "anchor" },
      ],
    };
    expect(parseCanvasBoard(board)?.edges).toEqual([
      { id: "e1", source: "photo", target: "video", role: "anchor" },
      { id: "e2", source: "motion", target: "video", role: "source" },
    ]);
  });

  it("sanitizes an unusably tiny persisted viewport", () => {
    const parsed = parseCanvasBoard({ version: 2, viewport: { x: 12, y: 18, zoom: 0.42 }, nodes: [], edges: [] });
    expect(parsed?.viewport).toEqual({ x: 12, y: 18, zoom: 0.65 });
  });

  it("upgrades Canvas V1 generic video nodes to V2 replicate nodes", () => {
    const old = { version: 1, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [{ ...node("v", "video_replicate"), kind: "video" }], edges: [] };
    const parsed = parseCanvasBoard(old);
    expect(parsed?.version).toBe(2);
    expect(parsed?.nodes[0].kind).toBe("video_replicate");
  });

  it("recognizes V2 boards", () => {
    const board: CanvasBoard = { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [], groups: [] };
    expect(parseCanvasBoard(board)).toEqual(board);
  });

  it("adds backward-compatible generation defaults to older image nodes and preserves their settings", () => {
    const defaults = { model: "gpt-image-2.5-flare", quality: "medium", resolution: "1K", aspectRatio: "1:1" };
    const board = { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [node("img", "image")], edges: [] };
    expect(parseCanvasBoard(board)?.nodes[0].imageGenerationConfig).toEqual(defaults);
    const configured = { ...board, nodes: [{ ...node("img", "image"), imageGenerationConfig: { model: "gpt-image-2.5-sunburst", quality: "high", resolution: "2K", aspectRatio: "9:16" } }] };
    expect(parseCanvasBoard(configured)?.nodes[0].imageGenerationConfig).toEqual(configured.nodes[0].imageGenerationConfig);
    const malformed = { ...configured, nodes: [{ ...configured.nodes[0], imageGenerationConfig: { ...configured.nodes[0].imageGenerationConfig, aspectRatio: "unsupported" } }] };
    expect(parseCanvasBoard(malformed)?.nodes[0].imageGenerationConfig).toEqual(defaults);
  });

  it("preserves generation configuration on generated image results after reload", () => {
    const config = { model: "gpt-image-2.5-flare", quality: "high", resolution: "2K", aspectRatio: "9:16" } as const;
    const board = { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [{ ...node("result", "result_image"), imageGenerationConfig: config }], edges: [] };
    expect(parseCanvasBoard(board)?.nodes[0].imageGenerationConfig).toEqual(config);
  });
});
