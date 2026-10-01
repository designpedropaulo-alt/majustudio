import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCanvasBoard } from "../src/shared/canvas";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const recoveryCss = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
const canvasV2Css = fs.readFileSync("src/client/canvas-v2.css", "utf8");
const providerCss = fs.readFileSync("src/client/provider-credits.css", "utf8");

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

  it("sanitizes a broken tiny persisted zoom before rendering", () => {
    const board = parseCanvasBoard({ version: 2, viewport: { x: 10, y: 20, zoom: 0.42 }, nodes: [], edges: [] });
    expect(board?.viewport).toEqual({ x: 10, y: 20, zoom: 0.65 });
  });

  it("shows an actionable empty state instead of a dead white canvas", () => {
    expect(canvas).toContain("canvasEmptyState");
    expect(canvas).toContain("Adicionar imagem");
    expect(canvas).toContain("Adicionar mídia");
  });

  it("keeps Canvas V2 as the final zoom-control owner", () => {
    expect(recoveryCss).not.toContain(".contextualCanvas .canvasZoom");
    expect(providerCss).not.toContain("canvasZoom");
    expect(canvasV2Css).toContain(".canvasPage.contextualCanvas .canvasZoom");
    expect(canvasV2Css).toContain("left:82px !important");
    expect(canvasV2Css).toContain("bottom:14px !important");
    expect(canvasV2Css).toContain("width:max-content !important");
  });

  it("keeps the recovery layer focused on graph and overlays", () => {
    expect(recoveryCss).toContain("Final graph + overlay ownership");
    expect(recoveryCss).not.toContain("width: 208px !important");
    expect(recoveryCss).not.toContain("button:nth-child(-n+3)");
    expect(recoveryCss).not.toContain(".canvasNodeHeading strong");
    expect(recoveryCss).not.toContain(".canvasCompactPrompt");
    expect(recoveryCss).toContain(".canvasPort");
    expect(recoveryCss).toContain(".canvasEdgePath");
  });

  it("does not reintroduce card-specific mobile geometry into recovery", () => {
    expect(recoveryCss).not.toContain("width: 42px !important");
    expect(recoveryCss).not.toContain("width: 206px !important");
    expect(recoveryCss).not.toContain("font-size: 8.5px");
  });
});
