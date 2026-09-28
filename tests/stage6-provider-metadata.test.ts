import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 provider metadata", () => {
  it("serializes provider metadata with normalized identity authority", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("...output.metadata");
    expect(route).toContain("identityAuthority:identity.authority");
    expect(route).toContain("JSON.stringify({...resultMetadata,identityAuthority:identity.authority})");
  });
});
