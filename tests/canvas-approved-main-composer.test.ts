import fs from "node:fs";
import { describe, expect, it } from "vitest";

const main = fs.readFileSync("src/client/main.tsx", "utf8");
const wrapper = fs.readFileSync("src/client/canvas/CanvasPage.tsx", "utf8");
const composer = fs.readFileSync("src/client/canvas/CanvasMainComposer.tsx", "utf8");
const generation = fs.readFileSync("src/client/canvas/canvas-main-composer-generation.ts", "utf8");
const css = fs.readFileSync("src/client/canvas/canvas-main-composer.css", "utf8");

describe("approved Canvas main composer", () => {
  it("routes the app through the organized Canvas wrapper", () => {
    expect(main).toContain('import { CanvasPage } from "./canvas/CanvasPage";');
    expect(wrapper).toContain('CanvasPage as LegacyCanvasPage');
    expect(wrapper).toContain("<CanvasMainComposer");
  });

  it("matches the approved v42 bottom dock geometry", () => {
    expect(css).toMatch(/\.canvasMainComposer\s*\{[\s\S]*?left:\s*50%/);
    expect(css).toMatch(/\.canvasMainComposer\s*\{[\s\S]*?bottom:\s*30px/);
    expect(css).toContain("width: min(600px, calc(100vw - 140px))");
    expect(css).toContain("border-radius: 24px");
    expect(css).toContain("background: #171717");
    expect(css).toContain("transform: translateX(-50%)");
  });

  it("bridges the composer plus button to the real Canvas palette", () => {
    expect(composer).toContain('document.querySelector<HTMLButtonElement>(".canvasPaletteTrigger")');
    expect(composer).toContain("trigger?.click()");
    expect(composer).toContain("onClick={openCanvasLibrary}");
  });

  it("uses the approved Imagem/Video switch instead of the discarded Agent chip", () => {
    expect(composer).toContain('className="canvasMainComposerModeSwitch"');
    expect(composer).toContain('>Imagem</button>');
    expect(composer).toContain('>Vídeo</button>');
    expect(composer).not.toContain("canvasMainComposerAgent");
    expect(composer).not.toContain(">Agente<");
    expect(composer).toContain('running ? "" : "→"');
  });

  it("uses custom MAJUSTUDIO settings controls rather than native selects", () => {
    expect(composer).toContain("canvasMainComposerSegment");
    expect(composer).toContain("canvasMainComposerChoice");
    expect(composer).toContain("canvasMainComposerSettingsDone");
    expect(composer).not.toContain("<select");
  });

  it("uses the real image-generation contract", () => {
    expect(composer).toContain('model: "gpt-image-2.5-sunburst"');
    expect(composer).toContain('quality: "medium"');
    expect(composer).toContain('resolution: "1K"');
    expect(composer).toContain("estimatedImageCredits(imageConfig)");
    expect(composer).toContain("executeMainComposerImageBatch");
  });

  it("reserves one generator and runs xN variations on that same source node", () => {
    expect(generation).toContain("const source = makeComposerImageNode");
    expect(generation).toContain("nodes: [...initialBoard.nodes, source]");
    expect(generation).toContain("for (let index = 0; index < args.quantity; index += 1)");
    expect(generation).toContain("sourceNodeId: source.id");
    expect(generation).toContain("latestBoard = await loadComposerCanvas(args.projectId)");
  });

  it("remounts and locks the legacy Canvas around composer generation", () => {
    expect(wrapper).toContain("composerBusy");
    expect(wrapper).toContain("setRevision((current) => current + 1)");
    expect(wrapper).toContain("window.setTimeout(resolve, 320)");
    expect(css).toContain(".canvasPageWithComposer.composerBusy > .canvasPage");
    expect(css).toContain("pointer-events: none");
  });

  it("does not route text-to-video through image animation or Motion Transfer", () => {
    expect(composer).toContain("Texto → vídeo ainda não possui rota de geração no backend atual");
    expect(composer).not.toContain("executeCanvasImageAnimation");
    expect(composer).not.toContain("executeCanvasVideoReplication");
    expect(generation).not.toContain("executeCanvasImageAnimation");
    expect(generation).not.toContain("executeCanvasVideoReplication");
  });
});
