import { describe, expect, it } from "vitest";
import { canConnectCanvasNodes, defaultCanvasEdgeRole } from "../src/shared/canvas";

describe("Canvas contract", () => {
  it("allows the approved image workflow connections", () => {
    expect(canConnectCanvasNodes("text", "image")).toBe(true);
    expect(canConnectCanvasNodes("upload", "image")).toBe(true);
    expect(canConnectCanvasNodes("dna", "image")).toBe(true);
    expect(canConnectCanvasNodes("image", "image")).toBe(true);
    expect(canConnectCanvasNodes("image", "video")).toBe(true);
    expect(canConnectCanvasNodes("result_image", "video")).toBe(true);
  });

  it("blocks meaningless connections", () => {
    expect(canConnectCanvasNodes("text", "dna")).toBe(false);
    expect(canConnectCanvasNodes("video", "dna")).toBe(false);
    expect(canConnectCanvasNodes("note", "image")).toBe(false);
  });

  it("assigns semantic default roles", () => {
    expect(defaultCanvasEdgeRole("text", "image")).toBe("prompt");
    expect(defaultCanvasEdgeRole("dna", "image")).toBe("identity");
    expect(defaultCanvasEdgeRole("result_image", "video")).toBe("anchor");
    expect(defaultCanvasEdgeRole("upload", "video")).toBe("source");
  });
});
