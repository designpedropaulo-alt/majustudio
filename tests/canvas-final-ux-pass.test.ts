import fs from "node:fs";
import { describe, expect, it } from "vitest";

const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
const productCss = fs.readFileSync("src/client/canvas-node-card-polish.css", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const select = fs.readFileSync("src/client/StudioSelect.tsx", "utf8");

describe("Canvas final UX pass", () => {
  it("renders smooth continuous connection paths with routed geometry", () => {
    expect(recovery).toContain("stroke-dasharray:none !important");
    expect(recovery).toContain("stroke-linecap:round !important");
    expect(recovery).toContain("stroke-linejoin:round !important");
    expect(recovery).toContain("shape-rendering:geometricPrecision !important");
    expect(recovery).not.toMatch(/vector-effect\s*:\s*non-scaling-stroke/);
    expect(canvas).toContain("function smoothEdgePath");
    expect(canvas).toContain("const detourX = Math.max(x1, x2)");
    expect(canvas).toContain("d={g.path}");
  });

  it("allows only one StudioSelect menu to remain open", () => {
    expect(select).toContain('const STUDIO_SELECT_OPEN_EVENT = "majustudio:studio-select-open"');
    expect(select).toContain("onOtherSelectOpen");
    expect(select).toContain("window.dispatchEvent(new CustomEvent(STUDIO_SELECT_OPEN_EVENT");
  });

  it("keeps product naming and empty cards simple in the product polish layer", () => {
    expect(productCss).toContain('content:"Imagem"');
    expect(productCss).toContain('content:"Vídeo"');
    expect(productCss).toContain("Creation cards read as simple actions");
    expect(canvas).toContain('image: "Imagem"');
    expect(canvas).toContain('video_animate: "Vídeo"');
  });
});
