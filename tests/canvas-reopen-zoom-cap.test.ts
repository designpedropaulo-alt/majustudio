import { describe, expect, it } from "vitest";
import { parseCanvasBoard } from "../src/shared/canvas";

function board(zoom: number) {
  return {
    version: 2,
    viewport: { x: 120, y: 80, zoom },
    nodes: [],
    edges: [],
    groups: [],
  };
}

describe("Canvas reopen zoom", () => {
  it("caps an oversized persisted zoom when the board is parsed again", () => {
    expect(parseCanvasBoard(board(1.44))?.viewport.zoom).toBe(1);
  });

  it("keeps a normal persisted zoom unchanged", () => {
    expect(parseCanvasBoard(board(0.8))?.viewport.zoom).toBe(0.8);
  });
});
