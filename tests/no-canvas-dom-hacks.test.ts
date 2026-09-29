import fs from "node:fs";
import { describe, expect, it } from "vitest";

const reactOwnedClientFiles = [
  "src/client/main.tsx",
  "src/client/CanvasPage.tsx",
  "src/client/CanvasImageAnimationControl.tsx",
  "src/client/CanvasUploadControl.tsx",
  "src/client/CanvasBatchUploadControl.tsx",
  "src/client/CanvasDnaPreview.tsx",
  "src/client/ProviderCreditsCard.tsx",
  "src/client/media-download.ts",
];

describe("Canvas frontend architecture", () => {
  it("does not mutate React-owned UI through MutationObserver enhancers", () => {
    const offenders = reactOwnedClientFiles.filter((file) => fs.readFileSync(file, "utf8").includes("MutationObserver"));
    expect(offenders).toEqual([]);
    expect(fs.existsSync("src/client/poyo-credits-card.ts")).toBe(false);
    expect(fs.existsSync("src/client/canvas-media-downloads.ts")).toBe(false);
    expect(fs.existsSync("src/client/canvas-image-animation.ts")).toBe(false);
  });

  it("keeps Canvas feature entrypoints inside the React application", () => {
    const html = fs.readFileSync("index.html", "utf8");
    expect(html).not.toContain("poyo-credits-card.ts");
    expect(html).not.toContain("canvas-media-downloads.ts");
    expect(html).not.toContain("canvas-image-animation.ts");
    expect(html).toContain('/src/client/main.tsx');
  });
});
