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

  it("matches the v42 black free-area shell and topbar", () => {
    expect(shell).toContain("grid-template-rows: 58px 1fr !important");
    expect(shell).toContain("background: #17181a !important");
    expect(shell).toContain("radial-gradient(circle at 50% 40%, rgba(255,255,255,.025), transparent 28%)");
    expect(shell).toContain("#000 !important");
  });

  it("quarantines the legacy visual world instead of mixing old nodes into v42", () => {
    expect(shell).toContain(".canvasPageWithComposer > .canvasPage.contextualCanvas .canvasWorld");
    expect(shell).toContain("visibility: hidden !important");
    expect(shell).toContain("pointer-events: none !important");
    expect(shell).toContain(".canvasContextInspector");
    expect(shell).toContain(".canvasMediaContextBar");
    expect(shell).toContain(".providerCreditsCard");
  });

  it("removes the old centered onboarding card", () => {
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasEmptyState\s*\{[\s\S]*?display:\s*none !important/);
  });

  it("keeps the library as a centered v42 overlay", () => {
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasPaletteContent\s*\{[\s\S]*?width:\s*min\(920px, calc\(100vw - 140px\)\) !important/);
    expect(shell).toMatch(/\.canvasPage\.contextualCanvas \.canvasPaletteContent\s*\{[\s\S]*?left:\s*50% !important/);
    expect(shell).toContain("bottom: 112px !important");
  });

  it("reduces the legacy zoom tray to the standalone approved Organizar control", () => {
    expect(shell).toContain(".canvasPage.contextualCanvas .canvasZoom > button:not(:last-child)");
    expect(shell).toContain("display: none !important");
    expect(shell).toContain(".canvasPage.contextualCanvas .canvasZoom > button:last-child");
    expect(shell).toContain("right: 18px !important");
    expect(shell).toContain("top: 76px !important");
  });
});
