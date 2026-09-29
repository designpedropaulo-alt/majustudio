import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const motion = readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");
const animation = readFileSync("src/client/CanvasImageAnimationControl.tsx", "utf8");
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

  it("connects image generation, Motion Transfer and native image animation as separate pipelines", () => {
    expect(canvas).toContain("executeCanvasImageGeneration");
    expect(canvas).toContain("runImageGeneration");
    expect(canvas).toContain("Gerar imagem");
    expect(canvas).toContain("CanvasMotionTransferControl");
    expect(motion).toContain("Gerar Motion Transfer");
    expect(canvas).toContain("CanvasImageAnimationControl");
    expect(animation).toContain("Gerar animação");
    expect(animation).toContain("/api/assets/");
    expect(canvas).not.toContain("/api/generation-runs");
    expect(canvas).not.toContain("/api/video-quote");
    expect(canvas).not.toContain("PoYo");
    expect(canvas).not.toContain("Geração no ChatGPT");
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

  it("shows full media and lets image/video nodes follow source aspect ratio", () => {
    expect(mediaCss).toContain("object-fit: contain");
    expect(mediaCss).toContain("height: auto");
    expect(mediaCss).toContain("max-height: none");
    expect(mediaCss).not.toContain("height: clamp(180px, 30vh, 300px)");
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

  it("wires Home create/generate actions to the real project-and-canvas flow", () => {
    expect(main).toContain('async function createProject(name: string): Promise<Project>');
    expect(main).toContain('const project = await createProject("Nova tela")');
    expect(main).toContain("onNewCanvas={createBlankCanvas}");
    expect(home).toContain("onNewCanvas: () => Promise<void>");
    expect(home).toContain("function startGenerating()");
    expect(home).toContain("onOpenProject(latestProject)");
    expect(home).toContain("await onNewCanvas()");
    expect(home).not.toContain('<button type="button" onClick={onLibrary}>Gerar</button>');
  });
});
