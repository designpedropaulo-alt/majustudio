import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const bar = fs.readFileSync("src/client/CanvasMediaContextBar.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-media-actions.css", "utf8");

describe("Canvas media contextual actions", () => {
  it("shows contextual actions only for selected media with an asset", () => {
    expect(canvas).toContain("CanvasMediaContextBar");
    expect(canvas).toContain("mediaBarPosition");
    expect(canvas).toContain('["upload", "result_image", "result_video"]');
    expect(bar).toContain("if (!node.assetId || !node.assetUrl) return null");
  });

  it("maps image media to reference, variation and animation workflows", () => {
    expect(bar).toContain('onAction("reference")');
    expect(bar).toContain('onAction("variation")');
    expect(bar).toContain('onAction("animate")');
    expect(canvas).toContain('addResultTarget(selectedMediaNode, "image", "reference")');
    expect(canvas).toContain('addResultTarget(selectedMediaNode, "image", "variation")');
    expect(canvas).toContain('addResultTarget(selectedMediaNode, "video_animate", "animate")');
  });

  it("maps video media to motion transfer using a semantic source edge", () => {
    expect(bar).toContain('onAction("motion")');
    expect(canvas).toContain('kind === "video_replicate" ? "source"');
    expect(canvas).toContain('addResultTarget(selectedMediaNode, "video_replicate", "motion")');
  });

  it("keeps the action bar compact, floating and mobile-safe", () => {
    expect(css).toContain(".contextualCanvas .canvasMediaContextBar");
    expect(css).toContain("position:absolute");
    expect(css).toMatch(/transform:\s*translate\(-50%,\s*-100%\)/);
    expect(css).toMatch(/@media\s*\(max-width:\s*760px\)/);
  });
});
