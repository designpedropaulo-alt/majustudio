import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { V42_APPROVED_SOURCE } from "../src/client/canvas-v42/croqui/canonical-source";

const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");

describe("Canvas v42 croqui-first runtime", () => {
  it("locks the exact approved croqui identity", () => {
    expect(V42_APPROVED_SOURCE.fileName).toBe("canvas-v42-approved.html");
    expect(V42_APPROVED_SOURCE.sha256).toBe("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(V42_APPROVED_SOURCE.byteLength).toBe(129801);
    expect(V42_APPROVED_SOURCE.styleChars).toBe(55242);
    expect(V42_APPROVED_SOURCE.scriptChars).toBe(58048);
    expect(V42_APPROVED_SOURCE.domIds).toHaveLength(48);
    expect(V42_APPROVED_SOURCE.runtimeFunctions).toHaveLength(56);
  });

  it("uses adapters instead of rebuilding the visual canvas", () => {
    expect(bridge).toContain("loadV42Project");
    expect(bridge).toContain("saveV42Project");
    expect(bridge).toContain("executeV42ImageGeneration");
    expect(bridge).toContain("uploadV42Files");
    expect(bridge).toContain("loadV42Resources");
    expect(bridge).toContain("setV42Favorite");
    expect(bridge).toContain("applyV42ResultAction");
    expect(bridge).not.toContain("CanvasV42Page");
    expect(bridge).not.toContain("LegacyCanvasPage");
    expect(bridge).not.toContain("react");
  });
});
