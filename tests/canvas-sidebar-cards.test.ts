import { describe, expect, it } from "vitest";
import fs from "node:fs";

const provider = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-sidebar-cards.css", "utf8");

describe("canvas sidebar unified cards", () => {
  it("loads the dedicated sidebar card stylesheet after the final canvas layer", () => {
    expect(provider).toContain('import "./canvas-final.css";');
    expect(provider).toContain('import "./canvas-sidebar-cards.css";');
    expect(provider.indexOf('canvas-sidebar-cards.css')).toBeGreaterThan(provider.indexOf('canvas-final.css'));
  });

  it("keeps the first three quick actions compact and turns the remaining tools into full-width cards", () => {
    expect(css).toContain("grid-template-columns: repeat(3, minmax(0, 1fr))");
    expect(css).toContain("button:nth-child(-n+3)");
    expect(css).toContain("button:nth-child(n+4)");
    expect(css).toContain("grid-column: 1 / -1");
    expect(css).toContain("grid-template-columns: 36px minmax(0, 1fr)");
  });

  it("gives every palette action an icon treatment and keeps mobile/tablet responsive rules", () => {
    for (let index = 1; index <= 8; index += 1) {
      expect(css).toContain(`button:nth-child(${index})::before`);
    }
    expect(css).toContain("@media (min-width: 761px) and (max-width: 1100px)");
    expect(css).toContain("@media (max-width: 760px)");
  });
});
