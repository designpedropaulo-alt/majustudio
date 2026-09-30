import fs from "node:fs";
import { describe, expect, it } from "vitest";

const provider = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-node-readability.css", "utf8");

describe("canvas node readability", () => {
  it("keeps media nodes visibly bounded instead of transparent floating rectangles", () => {
    expect(provider).toContain('import "./canvas-node-readability.css";');
    expect(css).toContain(".canvasNode-upload");
    expect(css).toContain(".canvasNode-result_image");
    expect(css).toContain(".canvasNode-result_video");
    expect(css).toContain(".canvasNode-dna");
    expect(css).toContain("border: 1px solid");
    expect(css).toContain("background: color-mix");
  });

  it("uses readable title/subtitle sizing with separate line boxes", () => {
    expect(css).toContain("display: grid");
    expect(css).toContain("font-size: 10.5px");
    expect(css).toContain("font-size: 7.5px");
    expect(css).toContain("line-height: 1.25");
    expect(css).toContain("line-height: 1.3");
  });

  it("keeps semantic edge labels out of node copy until interaction", () => {
    expect(css).toContain(".edgeRoleButton");
    expect(css).toContain("opacity: 0");
    expect(css).toContain(".canvasEdgeGroup:hover .edgeRoleButton");
  });
});
