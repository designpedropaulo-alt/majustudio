import fs from "node:fs";
import { describe, expect, it } from "vitest";

const script = fs.readFileSync("src/client/canvas-media-downloads.ts", "utf8");
const html = fs.readFileSync("index.html", "utf8");

describe("Canvas media downloads", () => {
  it("loads the generic download entrypoint", () => {
    expect(html).toContain('/src/client/canvas-media-downloads.ts');
  });

  it("adds a download action to Canvas nodes containing image or video media", () => {
    expect(script).toContain('.canvasPage .canvasNode');
    expect(script).toContain('.canvasNodeBody img, .canvasNodeBody video');
    expect(script).toContain('button.textContent = media.length > 1 ? "Baixar mídias" : "Baixar"');
  });

  it("does not duplicate existing result download actions", () => {
    expect(script).toContain('startsWith("baixar")');
    expect(script).toContain('hasNativeDownloadAction(node)');
  });

  it("forces a local file download and supports multiple media items", () => {
    expect(script).toContain('response.blob()');
    expect(script).toContain('anchor.download');
    expect(script).toContain('Promise.all(currentMedia.map');
  });
});
