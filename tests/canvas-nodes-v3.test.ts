import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas Nodes V3", () => {
  it("loads the V3 layer from the Canvas shell dependency", () => {
    const credits = readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(credits).toContain('import "./canvas-nodes-v3.css"');
  });

  it("promotes media nodes and keeps action nodes compact", () => {
    const css = readFileSync("src/client/canvas-nodes-v3.css", "utf8");
    expect(css).toContain("--cv3-media-width: 270px");
    expect(css).toContain("--cv3-action-width: 246px");
    expect(css).toContain(".canvasNode-result_image");
    expect(css).toContain(".canvasNode-video_replicate");
    expect(css).toContain(".canvasNode-text");
  });

  it("keeps the credits card compact in the top-right corner", () => {
    const css = readFileSync("src/client/provider-credits.css", "utf8");
    expect(css).toContain("right: 14px");
    expect(css).toContain("top: 72px");
    expect(css).toContain("bottom: auto");
    expect(css).toContain("width: 184px");
  });
});
