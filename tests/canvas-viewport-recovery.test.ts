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

  it("keeps the compact palette visible and expandable", () => {
    expect(recoveryCss).toContain(".contextualCanvas .canvasPalette.open");
    expect(recoveryCss).toContain("width: 206px");
    expect(recoveryCss).toContain("overflow: auto");
  });

  it("keeps the zoom toolbar pinned to bottom-left without stretching over the Canvas", () => {
    const zoomRule = recoveryCss.match(/\.contextualCanvas \.canvasZoom\s*\{([\s\S]*?)\}/)?.[1] ?? "";
    expect(zoomRule).toContain("inset: auto auto 12px 12px");
    expect(zoomRule).toContain("width: max-content");
    expect(zoomRule).toContain("height: auto");
  });
});
