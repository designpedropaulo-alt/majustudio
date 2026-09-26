import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const canvasCss = readFileSync("src/client/canvas.css", "utf8");
const mediaCss = readFileSync("src/client/canvas-media.css", "utf8");
const generationCss = readFileSync("src/client/canvas-generation.css", "utf8");
const dnaPreview = readFileSync("src/client/CanvasDnaPreview.tsx", "utf8");
const main = readFileSync("src/client/main.tsx", "utf8");
const home = readFileSync("src/client/HomeWorkspace.tsx", "utf8");
const sharedCanvas = readFileSync("src/shared/canvas.ts", "utf8");

describe("Canvas correction package", () => {
  it("makes connections selectable and deletable by double click", () => {
    expect(canvas).toContain("selectedEdgeId");
    expect(canvas).toContain('className="canvasEdgeHit"');
    expect(canvas).toContain("onDoubleClick");
    expect(canvas).toContain("deleteEdge(edge.id)");
    expect(canvas).toContain('notify("Ligação excluída")');
  });

  it("keeps connection lines solid with selected emphasis", () => {
    expect(canvasCss).toContain(".canvasEdgePath.selected");
    expect(canvasCss).toContain(".canvasEdgeHit");
    expect(canvasCss).not.toContain("stroke-dasharray");
  });

  it("measures real rendered node geometry for connections", () => {
    expect(canvas).toContain("ResizeObserver");
    expect(canvas).toContain("data-canvas-node-id");
    expect(canvas).toContain("offsetWidth");
    expect(canvas).toContain("offsetHeight");
    expect(canvas).not.toContain("NODE_HEIGHT");
  });

  it("treats cancelled runs as terminal and retries transient polling failures", () => {
    expect(canvas).toContain('"cancelled"');
    expect(canvas).toContain("isTerminalRunStatus");
    expect(canvas).toContain("failures += 1");
    expect(canvas).toContain("Math.min(1500 * (2 ** Math.min(failures, 4)), 15000)");
    expect(canvas).not.toContain("catch { trackedRuns.current.delete(runId); return; }");
  });

  it("keeps DNA limited to generation consumers and uses identity role", () => {
    expect(sharedCanvas).toContain('dna: ["image", "video_replicate", "video_animate"]');
    expect(sharedCanvas).toContain('if (source === "dna") return "identity"');
  });

  it("removes authority counters from the compact DNA node", () => {
    expect(dnaPreview).not.toContain("AUTORIDADES");
    expect(dnaPreview).not.toContain("groups.map");
    expect(dnaPreview).toContain("DNA canônico sincronizado");
  });

  it("shows media without cover-cropping inside Canvas nodes", () => {
    expect(mediaCss).toContain("object-fit: contain");
    expect(mediaCss).not.toContain("object-fit: cover");
    expect(generationCss).toContain("object-fit:contain");
    expect(generationCss).not.toContain("object-fit:cover");
  });

  it("uses the canvas-first home requested in the visual reference", () => {
    expect(main).toContain("HomeWorkspace");
    expect(home).toContain("Sua criatividade");
    expect(home).toContain("seu espaço de trabalho");
    expect(home).toContain("Nova tela");
    expect(home).toContain(">Gerar<");
    expect(home).toContain(">Tela<");
  });
});
