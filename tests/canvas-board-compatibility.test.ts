import { describe, expect, it } from "vitest";
import { parseCanvasBoard } from "../src/shared/canvas";

describe("Canvas board compatibility", () => {
  it("keeps valid nodes when a stale node cannot be normalized", () => {
    const board = parseCanvasBoard({
      version: 2,
      viewport: { x: -4000, y: -3000, zoom: 0.8 },
      nodes: [
        { id: "ok", kind: "text", x: 120, y: 80, title: "Prompt", text: "teste" },
        { id: "stale", kind: "legacy_removed_kind", x: 0, y: 0, title: "Antigo", text: "" },
      ],
      edges: [{ id: "bad-edge", source: "stale", target: "ok", role: "prompt" }],
    });

    expect(board).not.toBeNull();
    expect(board?.nodes.map((node) => node.id)).toEqual(["ok"]);
    expect(board?.edges).toEqual([]);
  });
});
