import fs from "node:fs";
import { describe, expect, it } from "vitest";

const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");

describe("Canvas V4 production polish", () => {
  it("centers the composer instead of offsetting it beside the node", () => {
    expect(inspector).toContain('import "./canvas-v4-polish.css"');
    expect(css).toContain("left:50% !important");
    expect(css).toContain("top:50% !important");
    expect(css).toContain("transform:translate(-50%, -42%) !important");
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

  it("uses one Dreamina-style grouped panel for image format settings", () => {
    expect(inspector).toContain("canvasV4QuickSettingsPanel");
    expect(inspector).toContain("Proporção");
    expect(inspector).toContain("Resolução");
    expect(inspector).toContain("Qualidade");
    expect(css).toContain(".canvasV4SegmentGrid.ratios");
    expect(css).toContain(".canvasV4SegmentGrid.compact");
    expect(css).toContain(".canvasV4SegmentGrid.quality");
  });

  it("standardizes composer control heights and spacing", () => {
    expect(css).toContain("gap:8px !important");
    expect(css).toContain("height:36px !important");
    expect(css).toContain("width:180px !important");
  });
});
