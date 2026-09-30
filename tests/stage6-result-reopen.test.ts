import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 result re-open", () => {
  it("persists result node into project_canvases rather than client-only state", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    const append = fs.readFileSync("src/server/generation-canvas-append.ts", "utf8");
    expect(route).toContain("appendGeneratedCanvasResult");
    expect(route).toContain("resultNodeId");
    expect(append).toContain("UPDATE project_canvases");
    expect(append).toContain("json_insert(board_json");
  });
});
