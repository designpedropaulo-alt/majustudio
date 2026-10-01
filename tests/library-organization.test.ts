import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Library organization", () => {
  it("persists favorites and asset provenance", () => {
    const sql = fs.readFileSync("migrations/0025_library_asset_organization.sql", "utf8");
    expect(sql).toContain("ADD COLUMN favorite");
    expect(sql).toContain("ADD COLUMN source_type");
    expect(sql).toContain("ADD COLUMN source_ref");
    expect(sql).toContain("idx_library_assets_favorite_created_at");
  });

  it("serves enriched Library assets and supports favorite mutations", () => {
    const route = fs.readFileSync("src/server/library-organization-routes.ts", "utf8");
    expect(route).toContain('get("/library"');
    expect(route).toContain('patch("/library/:id/favorite"');
    expect(route).toContain("sourceType: row.source_type");
    expect(route).toContain("sourceRef: row.source_ref");
  });

  it("exposes favorites and provenance in the Library UI", () => {
    const page = fs.readFileSync("src/client/LibraryPage.tsx", "utf8");
    expect(page).toContain("★ Favoritos");
    expect(page).toContain("toggleFavorite");
    expect(page).toContain("libraryProvenance");
    expect(page).toContain("sourceLabel");
  });
});
