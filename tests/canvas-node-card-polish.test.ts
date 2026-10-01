import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas node card polish", () => {
  it("loads the final card polish layer", () => {
    const credits = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(credits).toContain('import "./canvas-node-card-polish.css"');
  });

  it("keeps product nodes visually consistent", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain("--canvas-card-radius:16px");
    expect(css).toContain(".canvasNode-upload");
    expect(css).toContain(".canvasNode-result_image");
    expect(css).toContain(".canvasNode-result_video");
    expect(css).toContain(".canvasNode-image");
    expect(css).toContain(".canvasNode-video_animate");
    expect(css).toContain(".canvasNode-video_replicate");
    expect(css).toContain("width:256px !important");
    expect(css).toContain("width:232px !important");
  });

  it("preserves quiet ports and clear selected state", () => {
    const css = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
    expect(css).toContain(".canvasNode.selected");
    expect(css).toContain("opacity:.06 !important");
    expect(css).toContain("opacity:.9 !important");
  });
});
