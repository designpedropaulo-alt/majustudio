import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 Canvas board version", () => {
  it("persists generated media using Canvas v2", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    const append = fs.readFileSync("src/server/generation-canvas-append.ts", "utf8");
    expect(route).toContain("replaceGeneratedCanvasSource");
    expect(append).toContain("version=2");
  });
});
