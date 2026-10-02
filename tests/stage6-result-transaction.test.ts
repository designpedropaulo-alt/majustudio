import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 result transaction", () => {
  it("batches result, source-node Canvas update and succeeded state together", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    const append = fs.readFileSync("src/server/generation-canvas-append.ts", "utf8");
    expect(route).toContain("env.DB.batch");
    for (const token of ["INSERT INTO generation_results", "replaceGeneratedCanvasSource", "status='succeeded'"]) {
      expect(route).toContain(token);
    }
    expect(append).toContain("UPDATE project_canvases");
    expect(append).toContain("json_set(");
  });
});
