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
    expect(css).toContain("--canvas-card-radius:14px");
    expect(css).toContain(".canvasNode-upload");
    expect(css).toContain(".canvasNode-result_image");
    expect(css).toContain(".canvasNode-result_video");
    expect(css).toContain(".canvasNode-image");
    expect(css).toContain(".canvasNode-video_animate");
    expect(css).toContain(".canvasNode-video_replicate");
    expect(css).toContain("width:208px !important");
    expect(css).toContain("min-width:208px !important");
  });

  it("keeps the creation palette limited to four compact product concepts", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain(".canvasPaletteGrid > button:nth-child(n+5) { display:none !important; }");
    expect(css).toContain('content:"Upload"');
    expect(css).toContain('content:"Texto"');
    expect(css).toContain('content:"Imagem"');
    expect(css).toContain('content:"Vídeo"');
    expect(css).toContain("width:54px !important");
  });

  it("preserves quiet ports and clear selected state", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain(".canvasNode.selected");
    expect(css).toContain("opacity:.06 !important");
    expect(css).toContain("opacity:.88 !important");
  });
});
