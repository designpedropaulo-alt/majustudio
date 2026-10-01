import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dnaPage = readFileSync("src/client/DnaIdentityPage.tsx", "utf8");
const hub = readFileSync("src/client/DNAPage.tsx", "utf8");
const picker = readFileSync("src/client/AssetPicker.tsx", "utf8");
const server = readFileSync("src/server/index.ts", "utf8");
const migration = readFileSync("migrations/0011_dna_authority_groups.sql", "utf8");

describe("DNA authority groups UI and persistence", () => {
  it("uses grouped multi-image authorities instead of one fixed image per slot", () => {
    expect(hub).toContain("DnaIdentityPage");
    expect(dnaPage).toContain('key: "face_close"');
    expect(dnaPage).toContain('key: "expression_angle"');
    expect(dnaPage).toContain('key: "full_body"');
    expect(dnaPage).toContain('key: "back"');
    expect(dnaPage).not.toContain('key: "half_body"');
    expect(dnaPage).toContain("profile.authorities.face_close.map");
    expect(dnaPage).toContain("profile.authorities.expression_angle.map");
  });

  it("uses the reusable thumbnail picker for every DNA image choice", () => {
    expect(dnaPage).toContain('import { AssetPicker } from "./AssetPicker"');
    expect(dnaPage).not.toContain("<StudioSelect");
    expect(picker).toContain("assetPickerOption");
    expect(picker).toContain('<img src={asset.url} alt="" />');
    expect(picker).toContain("maxSelections === 1");
  });

  it("keeps the Identity Board complementary and persists authority groups separately", () => {
    expect(migration).toContain("identity_board_asset_id");
    expect(migration).toContain("CREATE TABLE dna_authority_assets");
    expect(server).toContain("DELETE FROM dna_authority_assets WHERE profile_id = 'maju'");
    expect(server).toContain("identity_board_asset_id = ?1");
  });
});
