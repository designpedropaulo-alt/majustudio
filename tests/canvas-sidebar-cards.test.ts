import { describe, expect, it } from "vitest";
import fs from "node:fs";

const provider = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-sidebar-cards.css", "utf8");

describe("canvas sidebar unified cards", () => {
  it("loads the dedicated sidebar and node readability styles after the final canvas layer", () => {
    expect(provider).toContain('import "./canvas-final.css";');
    expect(provider).toContain('import "./canvas-sidebar-cards.css";');
    expect(provider).toContain('import "./canvas-node-readability.css";');
    expect(provider.indexOf('canvas-sidebar-cards.css')).toBeGreaterThan(provider.indexOf('canvas-final.css'));
    expect(provider.indexOf('canvas-node-readability.css')).toBeGreaterThan(provider.indexOf('canvas-sidebar-cards.css'));
  });

  it("uses one horizontal card pattern for every sidebar action", () => {
    expect(css).toContain("grid-template-columns: 1fr !important");
    expect(css).toContain("button:nth-child(-n+3)");
    expect(css).toContain("button:nth-child(n+4)");
    expect(css).toContain("grid-template-columns: 38px minmax(0, 1fr)");
    expect(css).toContain("display: block !important");
  });

  it("keeps lighter typography/icons and responsive rules", () => {
    for (let index = 1; index <= 8; index += 1) {
      expect(css).toContain(`button:nth-child(${index})::before`);
    }
    expect(css).toContain("font-weight: 560");
    expect(css).toContain("font-weight: 420");
    expect(css).toContain("@media (min-width: 761px) and (max-width: 1100px)");
    expect(css).toContain("@media (max-width: 760px)");
  });
});
