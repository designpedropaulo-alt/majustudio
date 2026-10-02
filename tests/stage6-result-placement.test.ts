import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 inline result placement", () => {
  it("keeps generated media on the source node instead of creating a neighboring result node", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("constresultNodeId=request.sourceNodeId");
    expect(route).toContain("replaceGeneratedCanvasSource(env.DB,request.projectId,request.sourceNodeId,node,finishedAt)");
    expect(route).not.toContain("x:source.x+360,y:source.y");
    expect(route).not.toContain("constresultEdge=");
  });
});
