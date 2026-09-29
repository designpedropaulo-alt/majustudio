import { describe, expect, it } from "vitest";
import { parseCanvasBoard } from "../src/shared/canvas";

describe("Canvas hydration regressions", () => {
  it("falls back to current defaults when legacy image config is malformed", () => {
    const board = parseCanvasBoard({
      version: 2,
      viewport: { x: 0, y: 0, zoom: 0.8 },
      nodes: [{
        id: "image-1",
        kind: "image",
        x: 100,
        y: 100,
        title: "Imagem",
        text: "",
        imageGenerationConfig: { model: "legacy-model", quality: "high", resolution: "2K", aspectRatio: "4:5" },
      }],
      edges: [],
    });

    expect(board).not.toBeNull();
    expect(board?.nodes).toHaveLength(1);
    expect(board?.nodes[0].imageGenerationConfig?.model).toBe("gpt-image-2.5-flare");
  });
});
