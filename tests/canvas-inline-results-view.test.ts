import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas inline result view", () => {
  it("projects results only in the UI while persistence keeps the raw board", () => {
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(canvas).toContain("projectCanvasResults(nodes, edges)");
    expect(canvas).toContain("resultProjection.visualEdges.map");
    expect(canvas).toContain("resultProjection.hiddenNodeIds.has(node.id)");
    expect(canvas).toContain("<CanvasInlineResult result={inlineResult}");
    expect(canvas).toContain("const currentBoard = useCallback((): CanvasBoard => ({ version: 2, viewport, nodes, edges, groups })");
    expect(canvas).toContain("const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups }");
    expect(canvas).not.toContain("coalesceLegacyCanvasResults");
  });

  it("does not replace the stable server-side generator-to-result persistence contract", () => {
    const append = fs.readFileSync("src/server/generation-canvas-append.ts", "utf8");
    const image = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    const animation = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
    const motion = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");

    expect(append).toContain("appendGeneratedCanvasResult");
    expect(append).not.toContain("replaceGeneratedCanvasSource");
    expect(image).toContain("appendGeneratedCanvasResult");
    expect(animation).toContain("appendGeneratedCanvasResult");
    expect(motion).toContain("appendGeneratedCanvasResult");
  });
});
