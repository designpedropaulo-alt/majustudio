import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas image viewer", () => {
  it("opens every Canvas image in a centered contained preview", () => {
    const viewer = fs.readFileSync("src/client/canvas-image-viewer.ts", "utf8");
    const html = fs.readFileSync("index.html", "utf8");

    expect(viewer).toContain('target instanceof HTMLImageElement');
    expect(viewer).toContain('target.closest(".canvasPage")');
    expect(viewer).toContain('max-width: min(78vw, 1100px)');
    expect(viewer).toContain('max-height: min(78vh, 820px)');
    expect(viewer).toContain('object-fit: contain');
    expect(viewer).toContain('event.key === "Escape"');
    expect(viewer).toContain('if (event.target === overlay) closeViewer()');
    expect(html).toContain('/src/client/canvas-image-viewer.ts');
  });
});
