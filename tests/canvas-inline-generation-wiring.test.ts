import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("inline generation wiring", () => {
  it("updates generator nodes in place for image and video outputs", () => {
    const image = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    const animate = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
    const motion = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");
    for (const source of [image, animate, motion]) {
      expect(source).toContain("replaceGeneratedCanvasSource");
      expect(source).toContain("const resultNodeId = request.sourceNodeId");
      expect(source).not.toContain("const resultEdge = { id: crypto.randomUUID()");
    }
  });

  it("coalesces old result nodes and throttles high-frequency Canvas interactions", () => {
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    const css = fs.readFileSync("src/client/canvas-inline-results.css", "utf8");
    expect(canvas).toContain("coalesceLegacyCanvasResults");
    expect(canvas).toContain("requestAnimationFrame(flushMove)");
    expect(canvas).toContain("if (!serverLoaded || drag || pan || marquee || connecting) return");
    expect(canvas).toContain("hasInlineResult");
    expect(canvas).toContain("const detourX = Math.max(x1, x2) + 44");
    expect(canvas).not.toContain("Math.min(150, Math.abs(y2 - y1) * .34 + 72)");
    expect(css).toContain(".canvasNode-image.hasInlineResult > .canvasNodeBody");
    expect(css).toContain("display: block !important");
  });
});
