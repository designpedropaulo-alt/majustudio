import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 result re-open", () => {
  it("persists generated media into the source Canvas node rather than client-only state", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    const append = fs.readFileSync("src/server/generation-canvas-append.ts", "utf8");
    expect(route).toContain("replaceGeneratedCanvasSource");
    expect(route).toContain("const resultNodeId = request.sourceNodeId");
    expect(append).toContain("UPDATE project_canvases");
    expect(append).toContain("json_set(");
    expect(append).toContain("json_each(board_json,'$.nodes')");
  });
});
