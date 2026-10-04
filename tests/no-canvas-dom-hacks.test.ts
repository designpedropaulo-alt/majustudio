import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvasRuntimeFiles = ["src/client/main.tsx", "src/client/canvas-v42/croqui/connected-runtime.ts"];

describe("Canvas frontend architecture", () => {
  it("does not mutate the Studio shell through MutationObserver enhancers", () => {
    const offenders = canvasRuntimeFiles.filter((file) => fs.readFileSync(file, "utf8").includes("MutationObserver"));
    expect(offenders).toEqual([]);
    expect(fs.existsSync("src/client/CanvasPage.tsx")).toBe(false);
    expect(fs.existsSync("src/client/poyo-credits-card.ts")).toBe(false);
    expect(fs.existsSync("src/client/canvas-media-downloads.ts")).toBe(false);
    expect(fs.existsSync("src/client/canvas-image-animation.ts")).toBe(false);
  });

  it("keeps Studio navigation in React and the approved Canvas in the v42 runtime", () => {
    const html = fs.readFileSync("index.html", "utf8");
    const main = fs.readFileSync("src/client/main.tsx", "utf8");
    expect(html).toContain('/src/client/main.tsx');
    expect(main).toContain('/canvas-v42-preview.html');
    expect(main).not.toContain("legacyCanvas");
  });
});
