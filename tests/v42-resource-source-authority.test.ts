import { describe, expect, it, vi } from "vitest";
import type { LibraryAsset } from "../src/shared/library";
import { loadV42Resources } from "../src/client/canvas-v42/canvas-v42-resources";
import { buildCroquiResourceCatalog } from "../src/client/canvas-v42/croqui/resource-catalog";

function asset(overrides: Partial<LibraryAsset> & Pick<LibraryAsset, "id" | "kind" | "mimeType" | "sourceType">): LibraryAsset {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    kind: overrides.kind,
    identityVariant: overrides.identityVariant ?? null,
    identityRole: overrides.identityRole ?? null,
    mimeType: overrides.mimeType,
    sizeBytes: overrides.sizeBytes ?? 1,
    createdAt: overrides.createdAt ?? "2026-10-05T10:00:00.000Z",
    url: overrides.url ?? `/api/library/${overrides.id}/content`,
    favorite: overrides.favorite ?? false,
    sourceType: overrides.sourceType,
    sourceRef: overrides.sourceRef ?? null,
  };
}

describe("v42 resource source authority", () => {
  it("does not infer Referências or Resultados from Library provenance alone", () => {
    const prepared = asset({ id: "prepared-only", kind: "prepared", mimeType: "image/png", sourceType: "prepared" });
    const generated = asset({ id: "generated-only", kind: "generated_image", mimeType: "image/png", sourceType: "generated", sourceRef: "old-result" });
    const resources: any = {
      assets: [prepared, generated],
      dna: null,
      references: [],
      results: [],
    };
    const catalog = buildCroquiResourceCatalog(resources);
    expect(catalog.find((item) => item.assetId === prepared.id)?.cats).toEqual(["imagens"]);
    expect(catalog.find((item) => item.assetId === generated.id)?.cats).toEqual(["imagens"]);
    expect(catalog.some((item) => item.cats.includes("referencias"))).toBe(false);
    expect(catalog.some((item) => item.cats.includes("resultados"))).toBe(false);
  });

  it("exposes only the canonical identityBoard in DNA", () => {
    const board = asset({ id: "dna-board", kind: "identity", mimeType: "image/jpeg", sourceType: "identity", identityVariant: "identity_board", identityRole: "identity_board" });
    const face = asset({ id: "dna-face", kind: "identity", mimeType: "image/jpeg", sourceType: "identity", identityVariant: "face", identityRole: "face_close" });
    const resources: any = {
      assets: [board, face],
      dna: { id: "maju", name: "MAJU", traits: {}, rules: [], authorities: { face_close: [face], expression_angle: [], full_body: [], back: [] }, identityBoard: board, updatedAt: "now" },
      references: [],
      results: [],
    };
    const catalog = buildCroquiResourceCatalog(resources);
    expect(catalog.filter((item) => item.cats.includes("dna")).map((item) => item.assetId)).toEqual(["dna-board"]);
    expect(catalog.some((item) => item.assetId === "dna-face")).toBe(false);
  });

  it("keeps Library and DNA available when optional References and Results fail", async () => {
    const libraryAsset = asset({ id: "library-image", kind: "generated_image", mimeType: "image/png", sourceType: "upload" });
    const dnaProfile = { id: "maju", name: "MAJU", traits: {}, rules: [], authorities: { face_close: [], expression_angle: [], full_body: [], back: [] }, identityBoard: null, updatedAt: "now" };
    const request = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/library") return new Response(JSON.stringify({ assets: [libraryAsset] }), { status: 200 });
      if (url === "/api/dna/maju") return new Response(JSON.stringify({ profile: dnaProfile }), { status: 200 });
      return new Response("unavailable", { status: 503 });
    }) as typeof fetch;

    const bundle = await loadV42Resources("project-1", request);
    expect(bundle.assets.map((item) => item.id)).toEqual(["library-image"]);
    expect(bundle.dna?.id).toBe("maju");
    expect(bundle.references).toEqual([]);
    expect(bundle.results).toEqual([]);
  });

  it("fails closed when the required DNA source is unavailable", async () => {
    const request = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/library") return new Response(JSON.stringify({ assets: [] }), { status: 200 });
      return new Response("unavailable", { status: 503 });
    }) as typeof fetch;

    await expect(loadV42Resources("project-1", request)).rejects.toThrow("v42_dna_load_failed:503");
  });
});
