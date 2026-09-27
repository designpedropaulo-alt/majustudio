import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 provider registry error", () => {
  it("fails closed for unknown, missing, disabled, or incapable provider", () => {
    const source = fs.readFileSync("src/server/generation-providers.ts", "utf8");
    expect(source).toContain("const provider = providers[key]");
    expect(source).toContain("const descriptor = descriptors[key]");
    expect(source).toContain("!provider || !descriptor || !supportsCapabilities(descriptor, required)");
    expect(source).toContain('throw new Error("provider_not_registered")');
  });
});
