import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 no external execution", () => {
  it("has exactly one instantiated image provider and it is the mock", () => {
    const source = fs.readFileSync("src/server/generation-providers.ts", "utf8");
    expect(source).toContain('readonly key = "mock-image-v1"');
    expect(source).toContain("const mock = new MockImageProvider()");
    expect(source).toContain("const providers: Record<string, ImageGenerationProvider> = { [mock.key]: mock }");
    expect(source.match(/new MockImageProvider\(\)/g)?.length).toBe(1);
    expect(source).not.toContain('family: "external"');
  });
});
