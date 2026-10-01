import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas node card polish", () => {
  it("loads the final card polish layer from the Canvas owner", () => {
    const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
    const credits = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(recovery).toContain('@import "./canvas-node-card-polish.css";');
    expect(credits).not.toContain('import "./canvas-node-card-polish.css"');
  });

  it("keeps product nodes visually consistent", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain("--canvas-card-width:210px");
    expect(css).toContain("--canvas-card-radius:14px");
    expect(css).toContain(".canvasNode-upload");
    expect(css).toContain(".canvasNode-result_image");
    expect(css).toContain(".canvasNode-result_video");
    expect(css).toContain(".canvasNode-image");
    expect(css).toContain(".canvasNode-video_animate");
    expect(css).toContain(".canvasNode-video_replicate");
    expect(css).toContain("width:var(--canvas-card-width) !important");
    expect(css).toContain("height:148px !important");
    expect(css).toContain("min-height:148px !important");
  });

  it("keeps the creation palette limited structurally to four compact product concepts", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(canvas).toContain('const PALETTE_KINDS: CanvasNodeKind[] = ["upload", "text", "image", "video_animate"]');
    expect(css).not.toContain(".canvasPaletteGrid > button:nth-child(n+5)");
    expect(css).toContain('content:"Upload"');
    expect(css).toContain('content:"Texto"');
    expect(css).toContain('content:"Imagem"');
    expect(css).toContain('content:"Vídeo"');
    expect(css).toContain("max-width:56px !important");
  });

  it("keeps graph handles out of the card layer", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    const graph = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
    expect(css).not.toContain(".canvasPort");
    expect(css).not.toContain(".canvasEdgePath");
    expect(graph).toContain(".canvasPort");
    expect(graph).toContain(".canvasEdgePath");
  });
});
