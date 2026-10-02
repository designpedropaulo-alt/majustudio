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
    expect(loaded.dna.id).toBe("maju");
  });

  it("uses the existing Library favorite endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));
    await setV42Favorite("asset 1", true);
    expect(fetchMock).toHaveBeenCalledWith("/api/library/asset%201/favorite", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ favorite: true }) }));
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

  it("wires resource tabs and real actions through the croqui runtime bridge", () => {
    const page = fs.readFileSync("src/client/canvas-v42/CanvasV42Page.tsx", "utf8");
    const preview = fs.readFileSync("src/client/canvas-v42/preview.tsx", "utf8");
    const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
    expect(page).toContain(">Biblioteca</button>");
    expect(page).toContain(">Resultados</button>");
    expect(page).toContain("resources.dna?.identityBoard");
    expect(page).toContain('resultAction(active, "variation")');
    expect(page).toContain('resultAction(active, "animate")');
    expect(page).toContain("downloadV42Media");
    expect(preview).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(preview).toContain("bridge.actOnResult(result, action)");
    expect(bridge).toContain("loadV42Resources()");
    expect(bridge).toContain("saveV42Board(this.projectId, prepared.board)");
  });
});
