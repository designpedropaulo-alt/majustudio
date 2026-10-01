import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("MAJU DNA generation reference", () => {
  it("uses only the single canonical Identity Board as the DNA image reference", () => {
    const preflight = fs.readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    const execution = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");

    expect(preflight).toContain('name: "Identity Board canônica"');
    expect(preflight).toContain('role: "identity"');
    expect(preflight).toContain("dna?.identityBoardAssetId");
    expect(preflight).not.toContain("SELECT group_key,asset_id FROM dna_authority_assets");
    expect(preflight).not.toContain("...dna.authorityAssetIds.faceClose");
    expect(preflight).not.toContain('"Referência canônica MAJU"');

    expect(execution).toContain("maju_identity_board_required");
    expect(execution).toContain("ref.assetId === identity.identityBoardAssetId");
  });
});
