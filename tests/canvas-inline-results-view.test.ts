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

  it("replaces the generator placeholder visually once an inline result exists", () => {
    const css = fs.readFileSync("src/client/canvas-inline-result.css", "utf8");
    expect(css).toContain(".canvasNode.hasInlineResult > .canvasCompactSummary");
    expect(css).toMatch(/\.canvasNode\.hasInlineResult\s*>\s*\.canvasCompactSummary\s*\{[^}]*display:\s*none\s*!important/s);
    expect(css).toMatch(/\.canvasNode\.hasInlineResult\s*>\s*\.canvasNodeBody\s*\{[^}]*display:\s*block\s*!important/s);
  });

  it("shows xN variations inside the same generator card", () => {
    const inline = fs.readFileSync("src/client/CanvasInlineResult.tsx", "utf8");
    const projection = fs.readFileSync("src/client/canvas/canvas-result-projection.ts", "utf8");
    const css = fs.readFileSync("src/client/canvas-inline-result.css", "utf8");

    expect(projection).toContain("resultsByGeneratorId");
    expect(projection).toContain("resultItems: variationItems");
    expect(inline).toContain("canvasInlineVariations");
    expect(inline).toContain("x{variations.length}");
    expect(inline).toContain("setSelectedId(item.id)");
    expect(css).toContain(".canvasInlineVariationStrip");
  });

  it("does not run latest-result actions while previewing an older variation", () => {
    const inline = fs.readFileSync("src/client/CanvasInlineResult.tsx", "utf8");
    expect(inline).toContain("selectedIsLatest");
    expect(inline).toContain("!video && selectedIsLatest");
    expect(inline).toContain("downloadVariation(selectedVariation)");
  });

  it("lets inline video use the full card width and intrinsic aspect ratio", () => {
    const css = fs.readFileSync("src/client/canvas-inline-result.css", "utf8");
    expect(css).toContain(".canvasNode-video_animate.hasInlineResult .canvasInlineResult video.canvasMediaPreview");
    expect(css).toContain(".canvasNode-video_replicate.hasInlineResult .canvasInlineResult video.canvasMediaPreview");
    expect(css).toMatch(/video\.canvasMediaPreview[^}]*width:\s*100%\s*!important/s);
    expect(css).toMatch(/video\.canvasMediaPreview[^}]*height:\s*auto\s*!important/s);
    expect(css).toMatch(/video\.canvasMediaPreview[^}]*max-height:\s*none\s*!important/s);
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
