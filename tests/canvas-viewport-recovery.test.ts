import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const recoveryCss = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas viewport recovery", () => {
  it("fits actual node bounds instead of resetting blindly to the origin", () => {
    expect(canvas).toContain("fitCanvasToNodes");
    expect(canvas).toContain("Math.min(...nodes.map((node) => node.x))");
    expect(canvas).toContain("Math.max(...nodes.map((node) => node.x + (nodeSizes[node.id]?.width ?? NODE_W)))");
    expect(canvas).toContain("onClick={fitCanvasToNodes}");
  });

  it("recovers automatically when saved nodes are completely off screen", () => {
    expect(canvas).toContain("hasVisibleNode");
    expect(canvas).toContain("if (!hasVisibleNode) fitCanvasToNodes()");
  });

  it("shows an actionable empty state instead of a dead white canvas", () => {
    expect(canvas).toContain("canvasEmptyState");
    expect(canvas).toContain("Adicionar imagem IA");
    expect(canvas).toContain("Adicionar mídia");
  });

  it("keeps a persistent desktop sidebar using the existing palette actions", () => {
    const paletteRule = recoveryCss.match(/\.contextualCanvas \.canvasPalette,\s*\n\.contextualCanvas \.canvasPalette\.open\s*\{([\s\S]*?)\}/)?.[1] ?? "";
    expect(paletteRule).toContain("width: 208px !important");
    expect(paletteRule).toContain("bottom: 12px !important");
    expect(recoveryCss).toContain(".contextualCanvas .canvasPaletteContent");
    expect(recoveryCss).toContain("display: block !important");
  });

  it("uses the first three palette actions as a compact Quickbar", () => {
    expect(recoveryCss).toContain("button:nth-child(-n+3)");
    expect(recoveryCss).toContain("grid-template-columns: repeat(3, minmax(0, 1fr))");
  });

  it("keeps the zoom toolbar content-sized and outside the sidebar", () => {
    const zoomRule = recoveryCss.match(/\.contextualCanvas \.canvasZoom\s*\{([\s\S]*?)\}/)?.[1] ?? "";
    expect(zoomRule).toContain("top: auto !important");
    expect(zoomRule).toContain("right: auto !important");
    expect(zoomRule).toContain("bottom: 12px !important");
    expect(zoomRule).toContain("left: 232px !important");
    expect(zoomRule).toContain("width: max-content !important");
    expect(zoomRule).toContain("height: auto !important");
  });

  it("falls back to the compact expandable palette on mobile", () => {
    expect(recoveryCss).toContain("@media (max-width: 760px)");
    expect(recoveryCss).toContain("width: 42px !important");
    expect(recoveryCss).toContain("width: 206px !important");
  });
});
