import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("MAJU DNA generation reference", () => {
  it("uses only the canonical Identity Board as the DNA image reference", () => {
    const source = fs.readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    expect(source).toContain('name: "Identity Board canônica"');
    expect(source).toContain('role: "identity"');
    expect(source).not.toContain("SELECT group_key,asset_id FROM dna_authority_assets");
    expect(source).not.toContain("Autoridade MAJU ·");
  });
});
