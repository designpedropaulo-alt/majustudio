import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas generation diagnostics", () => {
  it("keeps the actual generation failure on the node instead of overwriting it with a generic label", () => {
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(canvas).toContain("function generationFailureStage(error: unknown)");
    expect(canvas).toContain("stage: failureStage");
    expect(canvas).not.toContain('updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: "Erro na geração" });');
  });
});
