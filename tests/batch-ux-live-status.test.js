import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const batch = readFileSync("src/client/CanvasBatchUploadControl.tsx", "utf8");
const batchCss = readFileSync("src/client/canvas-generation.css", "utf8");
const control = readFileSync("src/client/AgentControl.tsx", "utf8");
const controlCss = readFileSync("src/client/agent-control.css", "utf8");

describe("Batch UX and live generation status", () => {
  it("uses a native role selector with clear labels instead of a clipping custom dropdown", () => {
    expect(batch).toContain("Usar esta referência como");
    expect(batch).toContain("Referência geral");
    expect(batch).toContain("Composição / pose");
    expect(batch).toContain('className="canvasBatchRoleSelect"');
    expect(batch).not.toContain("openRoleFor");
    expect(batch).not.toContain("canvasBatchRoleMenu");
  });

  it("lets the reference list consume wheel scrolling without panning the canvas", () => {
    expect(batch).toContain('list.addEventListener("wheel", stopCanvasWheel, { passive: true })');
    expect(batch).toContain("event.stopPropagation()");
    expect(batchCss).toContain("overflow:auto");
    expect(batchCss).toContain("overscroll-behavior:contain");
  });

  it("surfaces live Agent progress while the user stays inside the Studio", () => {
    expect(control).toContain("function liveGeneration");
    expect(control).toContain("live?.stage");
    expect(control).toContain("live?.progress");
    expect(control).toContain("acompanhe aqui sem sair do Studio");
    expect(control).toContain("Cancelar geração");
    expect(control).toContain("Controlado pelo Agent");
    expect(control).not.toContain("Chrome</dt><dd>Segundo plano");
    expect(controlCss).toContain(".agentLiveStatus");
  });
});
