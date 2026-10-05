import fs from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadV42Resources } from "../src/client/canvas-v42/canvas-v42-resources";
import { buildCroquiResourceCatalog } from "../src/client/canvas-v42/croqui/resource-catalog";

afterEach(() => vi.restoreAllMocks());

const dnaProfile = {
  id: "maju",
  name: "MAJU",
  traits: {
    face: { shape: "oval", eyes: "hazel", brows: "brown", nose: "straight", lips: "natural" },
    skin: { tone: "light", undertone: "warm-neutral", freckles: "natural", texture: "natural" },
    hair: { base: "brown", roots: "dark", highlights: "caramel", hairstyleRule: "natural" },
    body: { build: "slim", definition: "natural", torso: "natural", waist: "natural" },
    proportions: { legs: "natural", hips: "natural", thighs: "natural", bust: "natural" },
    fixed: { tattoos: "none", jewelry: "none", phone: "silver", beautyFilter: "none" },
  },
  rules: ["a", "b", "c", "d"],
  authorities: { face_close: [], expression_angle: [], full_body: [], back: [] },
  identityBoard: {
    id: "dna-board",
    name: "DNA Maju real",
    kind: "identity",
    identityVariant: null,
    identityRole: "identity_board",
    mimeType: "image/png",
    sizeBytes: 10,
    createdAt: "2026-10-05T12:00:00Z",
    url: "/api/library/dna-board/content",
    favorite: false,
    sourceType: "identity",
    sourceRef: null,
  },
  updatedAt: "2026-10-05T12:00:00Z",
} as const;

describe("Canvas v42 resource selector regressions from browser recordings", () => {
  it("keeps Library and DNA usable even when Results or References fail", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({
        assets: [{
          id: "library-image",
          name: "Imagem real da Biblioteca",
          kind: "prepared",
          identityVariant: null,
          identityRole: null,
          mimeType: "image/png",
          sizeBytes: 20,
          createdAt: "2026-10-05T12:01:00Z",
          url: "/api/library/library-image/content",
          favorite: false,
          sourceType: "prepared",
          sourceRef: null,
        }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: dnaProfile }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "results_down" }), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "references_down" }), { status: 500 }));

    const resources = await loadV42Resources("project-real");
    const catalog = buildCroquiResourceCatalog(resources);

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(resources.assets).toHaveLength(1);
    expect(resources.results).toEqual([]);
    expect(resources.references).toEqual([]);
    expect(catalog.some((item) => item.name === "Imagem real da Biblioteca" && item.cats.includes("imagens"))).toBe(true);
    expect(catalog.some((item) => item.name === "DNA Maju real" && item.cats.includes("dna"))).toBe(true);
  });

  it("forbids the old demo fallback when a selected category is empty", () => {
    const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
    expect(exposure).toContain("selected=visible[0]||null");
    expect(exposure).not.toContain("visible[0]||assets[0]");
    expect(exposure).toContain("clearResourceSelection");
    expect(exposure).toContain("setResourceActionState(false)");
    expect(exposure).toContain("if(!selected||!assets.some(item=>item.id===selected.id)||!visible.some(item=>item.id===selected.id)) return null");
  });
});
