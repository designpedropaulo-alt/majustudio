import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function clientSources(dir = "src/client"): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) return clientSources(target);
    return /\.(ts|tsx|js|jsx)$/.test(entry.name) ? [target] : [];
  });
}

describe("Canvas frontend architecture", () => {
  it("does not mutate React-owned UI through MutationObserver enhancers", () => {
    const offenders = clientSources().filter((file) => fs.readFileSync(file, "utf8").includes("MutationObserver"));
    expect(offenders).toEqual([]);
  });

  it("keeps Canvas feature entrypoints inside the React application", () => {
    const html = fs.readFileSync("index.html", "utf8");
    expect(html).not.toContain("poyo-credits-card.ts");
    expect(html).not.toContain("canvas-media-downloads.ts");
    expect(html).not.toContain("canvas-image-animation.ts");
    expect(html).toContain('/src/client/main.tsx');
  });
});
