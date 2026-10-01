import fs from "node:fs";
import { describe, expect, it } from "vitest";

const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");

describe("Canvas V4 production polish", () => {
  it("keeps the composer attached to the selected node instead of centering it globally", () => {
    expect(inspector).toContain('import "./canvas-v4-polish.css"');
    expect(css).toContain("position:absolute !important");
    expect(css).toContain("transform:none !important");
    expect(css).not.toContain("left:50% !important");
    expect(css).not.toContain("top:50% !important");
  });

  it("turns the plus control into a real media attachment flow", () => {
    expect(inspector).toContain('aria-label="Anexar imagem ou vídeo"');
    expect(inspector).toContain('fetch("/api/canvas-assets"');
    expect(inspector).toContain('kind: "upload"');
    expect(inspector).toContain('target: node.id');
    expect(inspector).toContain('videoRoleForSource(uploadNode, isMotion)');
    expect(inspector).toContain('if (mediaKind === "image") return "anchor"');
    expect(inspector).toContain('if (mediaKind === "video") return motionMode ? "source" : "reference"');
  });

  it("uses one compact Dreamina-style grouped panel for image format settings", () => {
    expect(inspector).toContain("canvasV4QuickSettingsPanel");
    expect(inspector).toContain("Proporção");
    expect(inspector).toContain("Resolução");
    expect(inspector).toContain("Qualidade");
    expect(css).toContain(".canvasV4SegmentGrid.ratios");
    expect(css).toContain(".canvasV4SegmentGrid.compact");
    expect(css).toContain(".canvasV4SegmentGrid.quality");
    expect(css).toContain("width:310px");
    expect(css).toContain("max-height:300px");
  });

  it("standardizes compact composer control heights and spacing", () => {
    expect(css).toContain("gap:5px !important");
    expect(css).toContain("height:30px !important");
    expect(css).toContain("width:102px !important");
  });
});
