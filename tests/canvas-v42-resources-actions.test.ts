import fs from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CanvasBoard } from "../src/shared/canvas";
import { applyV42ResultAction, loadV42Resources, setV42Favorite } from "../src/client/canvas-v42/canvas-v42-resources";

afterEach(() => vi.restoreAllMocks());

describe("Canvas v42 real resources", () => {
  it("loads Library and canonical MAJU DNA through existing endpoints", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ assets: [{ id: "a1", name: "Imagem", kind: "generated_image", identityVariant: null, identityRole: null, mimeType: "image/png", sizeBytes: 1, createdAt: "2026-10-02T00:00:00Z", url: "/api/library/a1/content", favorite: false, sourceType: "generated", sourceRef: null }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: { id: "maju", name: "MAJU", authorities: { face_close: [], expression_angle: [], full_body: [], back: [] }, identityBoard: null } }), { status: 200 }));

    const loaded = await loadV42Resources();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/library", "/api/dna/maju"]);
    expect(loaded.assets[0]?.id).toBe("a1");
    expect(loaded.dna?.id).toBe("maju");
    expect(loaded.results).toEqual([]);
    expect(loaded.references).toEqual([]);
  });

  it("loads project Results and References into the same no-store resource bundle", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ assets: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: { id: "maju", name: "MAJU", authorities: { face_close: [], expression_angle: [], full_body: [], back: [] }, identityBoard: null } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [{ id: "result-1", projectId: "p 1", mediaKind: "image", mimeType: "image/png", createdAt: "2026-10-05T00:00:00Z", url: "/api/generation-results/result-1/media" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ references: [{ id: "ref-1", name: "Ref", assets: [] }] }), { status: 200 }));

    const loaded = await loadV42Resources("p 1");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/library",
      "/api/dna/maju",
      "/api/results?projectId=p%201",
      "/api/references",
    ]);
    expect(loaded.results[0]?.id).toBe("result-1");
    expect(loaded.references[0]?.id).toBe("ref-1");
  });

  it("uses the correct favorite endpoint for Library and Result assets", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));
    await setV42Favorite("asset 1", true);
    await setV42Favorite("result 1", false, "result");
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/library/asset%201/favorite", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ favorite: true }) }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/results/result%201/favorite", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ favorite: false }) }));
  });

  it("prepares reference, variation and animation from the persisted hidden result node", () => {
    const base: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [
        { id: "dna", kind: "dna", x: 0, y: 0, title: "DNA MAJU", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju" },
        { id: "generator", kind: "image", x: 100, y: 100, title: "Imagem", text: "prompt", composition: "free", clothes: "free", scene: "free", identity: "maju" },
        { id: "result", kind: "result_image", x: 300, y: 100, title: "Resultado", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju", assetId: "asset-result", assetUrl: "/api/library/asset-result/content", assetMediaKind: "image" },
      ],
      edges: [
        { id: "identity", source: "dna", target: "generator", role: "identity" },
        { id: "result-edge", source: "generator", target: "result", role: "result" },
      ],
      groups: [],
    };

    const variation = applyV42ResultAction({ board: base, resultId: "result", action: "variation" });
    const variationTarget = variation.board.nodes.find((node) => node.id === variation.targetId)!;
    expect(variationTarget.kind).toBe("image");
    expect(variationTarget.composition).toBe("preserve");
    expect(variation.board.edges).toContainEqual(expect.objectContaining({ source: "result", target: variation.targetId, role: "reference" }));
    expect(variation.board.edges).toContainEqual(expect.objectContaining({ source: "dna", target: variation.targetId, role: "identity" }));

    const animation = applyV42ResultAction({ board: base, resultId: "result", action: "animate" });
    expect(animation.board.nodes.find((node) => node.id === animation.targetId)?.kind).toBe("video_animate");
    expect(animation.board.edges).toContainEqual(expect.objectContaining({ source: "result", target: animation.targetId, role: "anchor" }));
  });

  it("wires the canonical project-backed resource bundle through the production runtime bridge", () => {
    const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
    const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
    const interactions = fs.readFileSync("src/client/canvas-v42/croqui/resource-interactions.ts", "utf8");
    expect(bridge).toContain("loadV42Resources(this.projectId)");
    expect(bridge).toContain("saveV42Board(this.projectId, prepared.board)");
    expect(runtime).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(runtime).toContain("buildCroquiResourceCatalog(state.resources)");
    expect(interactions).toContain("croqui.getSelectedAsset()");
    expect(interactions).toContain("runtime.actOnResult(result, mapped)");
  });
});
