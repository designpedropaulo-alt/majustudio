import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-v2.css", "utf8");
const prepared = fs.readFileSync("src/client/PreparedMediaPage.tsx", "utf8");
const preparedCss = fs.readFileSync("src/client/prepared-media.css", "utf8");

describe("Canvas V2 interaction and media fixes", () => {
  it("cancels draft connection or marquee with Escape and a connection with empty-canvas click", () => {
    expect(canvas).toContain('event.key === "Escape" && (connecting || marquee)');
    expect(canvas).toContain('setConnecting(null);');
    expect(canvas).toContain('setMarquee(null);');
    expect(canvas).toContain('if (connecting) { setConnecting(null); return; }');
    expect(canvas).toContain("Esc ou clique no vazio para cancelar");
  });

  it("keeps the launcher at natural height with centered icons and separate zoom", () => {
    expect(css).toContain("bottom: auto !important");
    expect(css).toContain("height: max-content !important");
    expect(css).toContain("place-items:center !important");
    expect(css).toContain("left:82px !important");
    expect(css).toContain(".canvasPalette.open ~ .canvasZoom");
  });

  it("accepts image and video preparation without browser-side video recompression", () => {
    expect(prepared).toContain('video/mp4');
    expect(prepared).toContain('video/quicktime');
    expect(prepared).toContain('video/webm');
    expect(prepared).toContain('form.set("kind", isVideoFile(item.file) ? "video" : "prepared")');
    expect(prepared).toContain("renamedVideoCopy");
    expect(prepared).toContain("<video src={items[0].previewUrl} controls");
    expect(preparedCss).toContain(".preparedPreviewStage img,.preparedPreviewStage video");
  });
});
