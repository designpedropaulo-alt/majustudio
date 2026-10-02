import fs from "node:fs";
import { describe, expect, it } from "vitest";

const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
const shell = fs.readFileSync("src/client/canvas/canvas-approved-shell.css", "utf8");

describe("approved Canvas shell", () => {
  it("loads the approved shell after the legacy Canvas visual layers", () => {
    const approvedImport = '@import "./canvas/canvas-approved-shell.css";';
    expect(recovery).toContain(approvedImport);
    expect(recovery.lastIndexOf(approvedImport)).toBeGreaterThan(recovery.lastIndexOf('@import "./canvas-zoom.css";'));
  });

  it("uses the approved black free-area shell", () => {
    expect(shell).toContain(".canvasPage.contextualCanvas .canvasViewport");
    expect(shell).toContain("background: #070707 !important");
    expect(shell).toContain("background-image: none !important");
  });

  it("removes the old centered onboarding card", () => {
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasEmptyState\s*\{[\s\S]*?display:\s*none !important/);
  });

  it("moves the existing plus launcher to the centered bottom position", () => {
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasPalette\s*\{[\s\S]*?bottom:\s*28px !important/);
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasPalette\s*\{[\s\S]*?left:\s*50% !important/);
    expect(shell).toContain("transform: translateX(-50%) !important");
  });

  it("keeps the palette as a centered overlay instead of a fixed sidebar", () => {
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasPaletteContent\s*\{[\s\S]*?width:\s*min\(680px, calc\(100vw - 32px\)\) !important/);
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasPaletteContent\s*\{[\s\S]*?left:\s*50% !important/);
  });
});
