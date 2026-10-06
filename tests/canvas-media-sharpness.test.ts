import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas media sharpness contract", () => {
  const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
  const css = fs.readFileSync("src/client/canvas.css", "utf8");

  it("avoids transformed world rendering at native 100 percent scale", () => {
    expect(page).toContain("isNativeScale");
    expect(page).toContain("left: worldX");
    expect(page).toContain("right: -worldX");
    expect(page).toContain("style={worldStyle}");
  });

  it("snaps pan and node coordinates to physical pixels", () => {
    expect(page).toContain("snapScreenPixel");
    expect(page).toContain("snapWorldPixel");
    expect(page).toContain("window.devicePixelRatio");
  });

  it("does not permanently promote the whole world to a transformed layer", () => {
    const start = css.indexOf(".canvasWorld");
    const end = css.indexOf("}", start);
    expect(css.slice(start, end + 1)).not.toContain("will-change");
  });
});
