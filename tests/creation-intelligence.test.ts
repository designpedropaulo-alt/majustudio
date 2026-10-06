import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isProtectedStudioMutation } from "../src/server/access-auth";

describe("creation intelligence workspace", () => {
  it("adds reference profiles, reference assets, and result favorites", () => {
    const sql=fs.readFileSync("migrations/0026_creation_intelligence.sql","utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS reference_profiles");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS reference_profile_assets");
    expect(sql).toContain("ADD COLUMN favorite");
  });
  it("mounts global results, references, and DNA restore routes", () => {
    const entry=fs.readFileSync("src/server/entry.ts","utf8");
    for(const route of ["resultsRoutes","referenceRoutes","dnaHistoryRoutes"]) expect(entry).toContain(route);
    expect(fs.readFileSync("src/server/results-routes.ts","utf8")).toContain('get("/results"');
    expect(fs.readFileSync("src/server/reference-routes.ts","utf8")).toContain('post("/references"');
    expect(fs.readFileSync("src/server/dna-history-routes.ts","utf8")).toContain('post("/dna/maju/history/:id/restore"');
  });
  it("exposes DNA, References, Results and Versions in one hub", () => {
    const page=fs.readFileSync("src/client/DNAPage.tsx","utf8");
    for(const label of ["DNA Maju","Referências","Resultados","Versões"]) expect(page).toContain(label);
  });
  it("creates clickable TikTok reference cards directly from profile links", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    const routes=fs.readFileSync("src/server/reference-routes.ts","utf8");
    const css=fs.readFileSync("src/client/intelligence.css","utf8");
    expect(page).toContain("referenceLinkComposer");
    expect(page).toContain("addProfileLink");
    expect(page).toContain("https://www.tiktok.com/@usuario");
    expect(page).toContain("referencesVisualMedia");
    expect(routes).toContain("normalizeProfileLink");
    expect(routes).toContain("invalid_tiktok_profile_url");
    expect(routes).toContain("duplicate:true");
    expect(css).toContain(".referenceLinkComposer");
    expect(css).toContain(".referencesVisualMedia");
  });

  it("enriches TikTok references from public metadata with a safe fallback", () => {
    const routes=fs.readFileSync("src/server/reference-routes.ts","utf8");
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    const migration=fs.readFileSync("migrations/0033_reference_profile_metadata.sql","utf8");
    expect(routes).toContain("fetchTikTokMetadata");
    expect(routes).toContain('metadataStatus = metadata ? "fetched" : "fallback"');
    expect(routes).toContain("og:image");
    expect(routes).toContain("followersCount");
    expect(routes).toContain("metadata_status=\'fetched\'");
    expect(page).toContain("avatarUrl");
    expect(page).toContain("followersCount");
    expect(migration).toContain("avatar_url");
    expect(migration).toContain("metadata_status");
  });

  it("backfills avatars for imported TikTok references", () => {
    const routes=fs.readFileSync("src/server/reference-routes.ts","utf8");
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    expect(routes).toContain('post("/references/enrich-missing"');
    expect(routes).toContain("metadata_status!='blocked'");
    expect(page).toContain("/api/references/enrich-missing");
    expect(page).toContain("enrichImportedProfiles");
  });

  it("falls back to a public TikTok avatar resolver when direct metadata has no image", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    expect(page).toContain("fallbackTikTokAvatar");
    expect(page).toContain("https://unavatar.io/tiktok/");
    expect(page).toContain("onError");
  });

  it("keeps reference cards focused on profile navigation and edit/remove actions", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    expect(page).not.toContain("Sem mídias vinculadas");
    expect(page).not.toContain("Adicionar mídia");
    expect(page).not.toContain("☆ Favoritar");
    expect(page).not.toContain("★ Favorito");
    expect(page).toContain("referencesVisualActions");
    expect(page).toContain(">Editar</button>");
    expect(page).toContain(">Excluir</button>");
  });

  it("keeps categories visible on cards and in the browsing controls", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    const css=fs.readFileSync("src/client/intelligence.css","utf8");
    expect(page).toContain("referenceCategoryTags");
    expect(page).toContain('["Outros"]');
    expect(page).toContain("referencesSidebar");
    expect(page).toContain("referencesTopFilters");
    expect(css).toContain("repeat(4,minmax(0,1fr))");
    expect(css).toContain(".referencesSidebar");
  });

  it("filters reference cards by any category tag", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    const css=fs.readFileSync("src/client/intelligence.css","utf8");
    expect(page).toContain("selectedCategory");
    expect(page).toContain("Filtrar referências por categoria");
    expect(page).toContain('selectedCategory==="Todas"');
    expect(page).toContain("normalizedParts.includes(selectedCategory)");
    expect(page).toContain("referencesTopFilters");
    expect(css).toContain(".referencesTopFilters");
  });

  it("implements the approved References sidebar/card layout", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    const css=fs.readFileSync("src/client/intelligence.css","utf8");
    expect(page).toContain("referencesSelectedLayout");
    expect(page).toContain("referencesSidebar");
    expect(page).toContain("referencesVisualGrid");
    expect(page).toContain("Faixa de seguidores");
    expect(page).toContain("Mais relevantes");
    expect(page).toContain("Limpar filtros");
    expect(page).toContain("Ver perfil ↗");
    expect(css).toContain("grid-template-columns:250px minmax(0,1fr)");
    expect(css).toContain("grid-template-columns:repeat(4,minmax(0,1fr))");
    expect(css).toContain("aspect-ratio:16/10");
  });

  it("separates Brazilian and international reference collections", () => {
    const page=fs.readFileSync("src/client/ReferencesPage.tsx","utf8");
    const routes=fs.readFileSync("src/server/reference-routes.ts","utf8");
    const migration=fs.readFileSync("migrations/0035_international_references.sql","utf8");
    expect(page).toContain("Referências · Internacionais");
    expect(page).toContain('setCollection("internacional")');
    expect(page).toContain("referencesCollectionTabs");
    expect(page).toContain("ref.country");
    expect(routes).toContain('c.req.query("collection")');
    expect(routes).toContain("collection,country");
    expect(migration).toContain("ADD COLUMN collection");
    expect(migration).toContain("'internacional'");
    expect(migration).toContain("curadoria-intl-030-reginabarceloo");
  });

  it("protects new mutations with Studio Access", () => {
    expect(isProtectedStudioMutation(new Request("https://studio.test/api/references",{method:"POST"}))).toBe(true);
    expect(isProtectedStudioMutation(new Request("https://studio.test/api/results/r1/favorite",{method:"PATCH"}))).toBe(true);
    expect(isProtectedStudioMutation(new Request("https://studio.test/api/dna/maju/history/v1/restore",{method:"POST"}))).toBe(true);
  });
});
