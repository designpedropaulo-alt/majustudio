import fs from "node:fs";
import { describe, expect, it } from "vitest";

const finalCss = fs.readFileSync("src/client/canvas-final.css", "utf8");
const credits = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas final visual polish", () => {
  it("loads the final visual layer from the Canvas-only provider card path", () => {
    expect(credits).toContain('import "./canvas-final.css"');
  });

  it("keeps ports visually quiet while preserving a larger hit area", () => {
    expect(finalCss).toContain(".contextualCanvas .canvasPort {");
    expect(finalCss).toContain("width: 8px");
    expect(finalCss).toContain("opacity: .12");
    expect(finalCss).toContain(".contextualCanvas .canvasPort::before");
    expect(finalCss).toContain("inset: -7px");
  });

  it("keeps connections visible and stronger when selected", () => {
    expect(finalCss).toContain(".contextualCanvas .canvasEdgePath {");
    expect(finalCss).toContain("stroke-width: 1.15");
    expect(finalCss).toContain(".contextualCanvas .canvasEdgePath.selected");
    expect(finalCss).toContain("stroke-width: 1.8");
  });

  it("applies final breathing room and smaller type to nodes", () => {
    expect(finalCss).toContain("min-height: 46px");
    expect(finalCss).toContain("padding: 9px 11px 8px");
    expect(finalCss).toContain("padding: 4px 11px 13px");
    expect(finalCss).toContain("font-size: 7.6px");
    expect(finalCss).toContain("font-size: 6.1px");
  });

  it("keeps sidebar, inspector and phone/tablet layouts bounded", () => {
    expect(finalCss).toContain("width: 196px !important");
    expect(finalCss).toContain("@media (min-width: 761px) and (max-width: 1100px)");
    expect(finalCss).toContain("@media (max-width: 760px)");
    expect(finalCss).toContain("width: min(210px, calc(100vw - 20px))");
    expect(finalCss).toContain("max-height: min(70vh, 520px)");
  });

  it("uses a real non-destructive three-dot node menu", () => {
    expect(canvas).toContain('className="canvasNodeMenuButton"');
    expect(canvas).toContain('aria-label="Ações do bloco"');
    expect(canvas).toContain('>•••</button>');
    expect(canvas).toContain('className="canvasNodeMenu"');
    expect(canvas).toContain("Duplicar bloco");
    expect(canvas).toContain("Excluir bloco");
    expect(canvas).not.toContain('className="canvasDeleteNode"');
    expect(finalCss).toContain(".contextualCanvas .canvasNodeMenuButton");
    expect(finalCss).toContain(".canvasNodeMenu {");
  });

  it("duplicates a node without cloning its connections", () => {
    expect(canvas).toContain("const duplicateNode = useCallback((source: CanvasNode)");
    expect(canvas).toContain("duplicate.id = crypto.randomUUID()");
    expect(canvas).toContain("duplicate.x += 28");
    expect(canvas).toContain("duplicate.y += 28");
    expect(canvas).not.toContain("duplicateEdge");
  });
});
