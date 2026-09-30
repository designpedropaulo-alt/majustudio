import fs from "node:fs";
import { describe, expect, it } from "vitest";

const provider = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-v2.css", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas V2 visual system", () => {
  it("loads one consolidated Canvas visual override layer", () => {
    expect(provider).toContain('import "./canvas-v2.css";');
    expect(provider).not.toContain("canvas-final.css");
    expect(provider).not.toContain("canvas-sidebar-cards.css");
    expect(provider).not.toContain("canvas-node-readability.css");
    expect(provider).not.toContain("canvas-inspector-readable.css");
  });

  it("keeps the visual language theme-native instead of hardcoding a dark canvas", () => {
    expect(css).toContain("var(--surface)");
    expect(css).toContain("var(--surface-2)");
    expect(css).toContain("var(--text)");
    expect(css).toContain("var(--muted)");
    expect(css).toContain("var(--line)");
    expect(css).not.toMatch(/background:\s*#0[0-9a-f]{2,5}/i);
  });

  it("uses a compact expandable launcher like a creative canvas toolbar", () => {
    expect(css).toContain(".canvasPalette");
    expect(css).toContain("width: 54px !important");
    expect(css).toContain("width: 264px !important");
    expect(css).toContain(".canvasPaletteTrigger");
    expect(canvas).toContain("PALETTE_KINDS.map");
  });

  it("keeps nodes readable and connections available but visually quiet", () => {
    expect(css).toContain("width: 236px");
    expect(css).toContain("font-size: 13px !important");
    expect(css).toContain(".canvasPort");
    expect(css).toContain("opacity: .22");
    expect(css).toContain(".canvasEdgePath");
    expect(canvas).toContain("canvasPortIn");
    expect(canvas).toContain("canvasPortOut");
  });

  it("keeps a roomy contextual inspector and responsive safeguards", () => {
    expect(css).toContain("width: 320px !important");
    expect(css).toContain("@media (max-width: 760px)");
    expect(css).toContain("width: min(320px, calc(100vw - 16px)) !important");
  });

  it("keeps the empty state centered and action-first", () => {
    expect(css).toContain(".canvasEmptyState");
    expect(css).toContain(".canvasEmptyActions");
    expect(canvas).toContain("Comece pelo que você quer criar");
    expect(canvas).toContain("Adicionar mídia");
    expect(canvas).toContain("Adicionar imagem IA");
  });
});
