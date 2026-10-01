import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas media viewer", () => {
  const viewer = fs.readFileSync("src/client/canvas-image-viewer.ts", "utf8");
  const html = fs.readFileSync("index.html", "utf8");

  it("opens every Canvas image in a centered contained preview", () => {
    expect(viewer).toContain('target instanceof HTMLImageElement');
    expect(viewer).toContain('target.closest(".canvasPage")');
    expect(viewer).toContain('max-width: min(82vw, 1120px)');
    expect(viewer).toContain('max-height: min(78vh, 820px)');
    expect(viewer).toContain('object-fit: contain');
    expect(viewer).toContain('event.key === "Escape"');
    expect(viewer).toContain('if (event.target === overlay) closeViewer()');
    expect(html).toContain('/src/client/canvas-image-viewer.ts');
  });

  it("opens generated video in the same contained viewer without stealing native controls", () => {
    expect(viewer).toContain('target instanceof HTMLVideoElement');
    expect(viewer).toContain('.canvasPage .canvasNode-result_video');
    expect(viewer).toContain('document.addEventListener("dblclick", onCanvasVideoDoubleClick, true)');
    expect(viewer).toContain('video.controls = true');
    expect(viewer).toContain('video.playsInline = true');
    expect(viewer).toContain('video.autoplay = true');
    expect(viewer).toContain('if (video instanceof HTMLVideoElement) video.pause()');
    expect(viewer).toContain('max-height: min(78vh, 820px)');
  });
});
