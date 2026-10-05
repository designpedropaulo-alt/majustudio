import { describe, expect, it } from "vitest";
import { canConnectCanvasNodes, defaultCanvasEdgeRole, defaultCanvasEdgeRoleForNodes } from "../src/shared/canvas";

describe("v42 generation node wiring contract", () => {
  it("connects DNA to generation as identity", () => {
    expect(canConnectCanvasNodes("dna", "image")).toBe(true);
    expect(canConnectCanvasNodes("dna", "video_replicate")).toBe(true);
    expect(canConnectCanvasNodes("dna", "video_animate")).toBe(true);
    expect(defaultCanvasEdgeRole("dna", "image")).toBe("identity");
    expect(defaultCanvasEdgeRole("dna", "video_replicate")).toBe("identity");
    expect(defaultCanvasEdgeRole("dna", "video_animate")).toBe("identity");
  });

  it("uses uploaded images as anchors and uploaded videos as motion sources", () => {
    expect(defaultCanvasEdgeRoleForNodes(
      { kind: "upload", assetMediaKind: "image" },
      { kind: "video_replicate" },
    )).toBe("anchor");
    expect(defaultCanvasEdgeRoleForNodes(
      { kind: "upload", assetMediaKind: "video" },
      { kind: "video_replicate" },
    )).toBe("source");
    expect(defaultCanvasEdgeRoleForNodes(
      { kind: "upload", assetMediaKind: "image" },
      { kind: "video_animate" },
    )).toBe("anchor");
  });

  it("connects image-generation references with their semantic roles", () => {
    expect(defaultCanvasEdgeRole("text", "image")).toBe("prompt");
    expect(defaultCanvasEdgeRole("reference_batch", "image")).toBe("batch");
    expect(defaultCanvasEdgeRole("upload", "image")).toBe("reference");
    expect(defaultCanvasEdgeRole("result_image", "image")).toBe("reference");
  });

  it("allows generated media to feed the next generation step", () => {
    expect(canConnectCanvasNodes("result_image", "image")).toBe(true);
    expect(canConnectCanvasNodes("result_image", "video_animate")).toBe(true);
    expect(canConnectCanvasNodes("result_image", "video_replicate")).toBe(true);
    expect(canConnectCanvasNodes("result_video", "video_replicate")).toBe(true);
    expect(defaultCanvasEdgeRole("result_image", "video_animate")).toBe("anchor");
    expect(defaultCanvasEdgeRole("result_video", "video_replicate")).toBe("source");
  });
});
