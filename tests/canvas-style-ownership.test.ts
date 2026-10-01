import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const credits = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas style ownership", () => {
  it("keeps Canvas-wide layout out of the credits widget", () => {
    for (const file of ["canvas-v2.css", "canvas-nodes-v3.css", "canvas-node-card-polish.css", "canvas-zoom.css", "canvas-v4-studio.css", "canvas-v4-studio-fixes.css"]) {
      expect(credits).not.toContain(file);
    }
    expect(credits).toContain('import "./provider-credits.css"');
  });

  it("loads legacy Canvas layout from the Canvas final ownership layer", () => {
    expect(canvas).toContain('import "./canvas-recovery.css"');
    for (const file of ["canvas-v2.css", "canvas-nodes-v3.css", "canvas-node-card-polish.css", "canvas-zoom.css"]) {
      expect(recovery).toContain(`@import "./${file}";`);
    }
  });

  it("renders exactly one input and one output port per node", () => {
    expect(canvas.match(/className="canvasPort canvasPortIn"/g)).toHaveLength(1);
    expect(canvas.match(/className="canvasPort canvasPortOut"/g)).toHaveLength(1);
  });

  it("keeps final graph and overlay presentation in one final layer", () => {
    expect(recovery).toContain("Final graph + overlay ownership");
    expect(recovery).toContain("This layer owns menus, ports and edges only");
    expect(recovery).toContain(".canvasPage.contextualCanvas .canvasPortIn");
    expect(recovery).toContain(".canvasPage.contextualCanvas .canvasPortOut");
    expect(recovery).toMatch(/stroke-dasharray:\s*none\s*!important/);
    expect(recovery).toMatch(/shape-rendering:\s*geometricPrecision\s*!important/);
  });
});
