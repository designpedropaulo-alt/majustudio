import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("MAJU DNA generation reference", () => {
  it("uses the canonical Identity Board and configured authority assets as identity references", () => {
    const source = fs.readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    expect(source).toContain("SELECT group_key,asset_id FROM dna_authority_assets");
    expect(source).toContain("dna.identityBoardAssetId");
    expect(source).toContain("...dna.authorityAssetIds.faceClose");
    expect(source).toContain("...dna.authorityAssetIds.expressionAngle");
    expect(source).toContain("...dna.authorityAssetIds.fullBody");
    expect(source).toContain("...dna.authorityAssetIds.back");
    expect(source).toContain('role: "identity"');
    expect(source).toContain("new Set(canonicalIds)");
    expect(source).toContain('"Identity Board canônica"');
    expect(source).toContain('"Referência canônica MAJU"');
  });
});
