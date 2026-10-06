import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas media sharpness contract", () => {
  const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
  const css = fs.readFileSync("src/client/canvas.css", "utf8");

  it("does not transform the Canvas world at native 100 percent scale", () => {
    expect(page).toContain("isNativeScale");
    expect(page).toContain("left: worldX");
    expect(page).toContain("right: -worldX");
    expect(page).toContain("style={worldStyle}");
  });

  it("snaps pan and node positions to physical pixels", () => {
    expect(page).toContain("snapScreenPixel");
    expect(page).toContain("snapWorldPixel");
    expect(page).toContain("window.devicePixelRatio");
  });

  it("does not permanently promote the whole Canvas world to a transformed layer", () => {
    const worldStart = css.indexOf(".canvasWorld");
    const worldEnd = css.indexOf("}", worldStart);
    const worldBlock = css.slice(worldStart, worldEnd + 1);
    expect(worldBlock).not.toContain("will-change");
  });
});
