import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 client provider neutrality", () => {
  it("does not expose the mock provider key in the official v42 Canvas runtime", () => {
    const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
    expect(runtime).not.toContain("mock-image-v1");
  });
});
