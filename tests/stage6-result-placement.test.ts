import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 result placement", () => {
  it("places result next to source without mutating source node", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("x:source.x+360,y:source.y");
    expect(route).toContain("appendGeneratedCanvasResult(env.DB,request.projectId,node,resultEdge,finishedAt)");
    expect(route).not.toContain("nodes:[...board.nodes,node]");
  });
});
