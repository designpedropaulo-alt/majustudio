import fs from "node:fs";
import { describe, expect, it } from "vitest";

const provider = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-inspector-readable.css", "utf8");

describe("contextual inspector readability", () => {
  it("loads the readability layer after the existing Canvas visual layers", () => {
    expect(provider).toContain('import "./canvas-inspector-readable.css";');
    expect(provider.indexOf("canvas-inspector-readable.css")).toBeGreaterThan(provider.indexOf("canvas-node-readability.css"));
  });

  it("keeps desktop inspector large enough to read", () => {
    expect(css).toContain("width: 286px");
    expect(css).toContain("font-size: 11.5px");
    expect(css).toContain("min-height: 40px");
    expect(css).toContain("font-size: 8.8px");
  });

  it("keeps tablet and mobile bounded to the viewport", () => {
    expect(css).toContain("width: 258px");
    expect(css).toContain("width: min(286px, calc(100vw - 20px))");
    expect(css).toContain("max-width: calc(100vw - 20px)");
  });
});
