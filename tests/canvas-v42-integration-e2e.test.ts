import { afterEach, describe, expect, it, vi } from "vitest";
import type { CanvasBoard } from "../src/shared/canvas";
import { canvasBoardToV42 } from "../src/client/canvas-v42/canvas-v42-adapter";
import { applyV42ResultAction, loadV42Resources } from "../src/client/canvas-v42/canvas-v42-resources";
import { loadV42Project, saveV42Board } from "../src/client/canvas-v42/canvas-v42-store";

afterEach(() => vi.restoreAllMocks());

describe("Canvas v42 isolated integration E2E contract", () => {
  it("loads real contracts, prepares a result action, saves and reopens without losing result or identity lineage", async () => {
    let stored: CanvasBoard = {
      version: 2,
      viewport: { x: 12, y: -8, zoom: 0.95 },
      nodes: [
        { id: "dna", kind: "dna", x: 0, y: 0, title: "DNA MAJU", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju" },
        { id: "generator", kind: "image", x: 100, y: 80, title: "Imagem", text: "retrato", composition: "free", clothes: "free", scene: "free", identity: "maju" },
        { id: "result", kind: "result_image", x: 300, y: 80, title: "Resultado", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju", assetId: "asset-result", assetUrl: "/api/library/asset-result/content", assetMediaKind: "image" },
      ],
      edges: [
        { id: "identity", source: "dna", target: "generator", role: "identity" },
        { id: "result-edge", source: "generator", target: "result", role: "result" },
      ],
      groups: [],
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/projects/project-e2e/canvas" && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ board: stored }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url === "/api/projects/project-e2e/canvas" && init?.method === "PUT") {
        const payload = JSON.parse(String(init.body)) as { board: CanvasBoard };
        stored = payload.board;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url === "/api/library") {
        return new Response(JSON.stringify({ assets: [{ id: "asset-result", name: "Resultado", kind: "generated_image", identityVariant: null, identityRole: null, mimeType: "image/png", sizeBytes: 12, createdAt: "2026-10-02T00:00:00Z", url: "/api/library/asset-result/content", favorite: false, sourceType: "generated", sourceRef: null }] }), { status: 200 });
      }
      if (url === "/api/dna/maju") {
        return new Response(JSON.stringify({ profile: { id: "maju", name: "MAJU", traits: {}, rules: [], authorities: { face_close: [], expression_angle: [], full_body: [], back: [] }, identityBoard: null, updatedAt: "2026-10-02T00:00:00Z" } }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    });

    const [loaded, resources] = await Promise.all([loadV42Project("project-e2e"), loadV42Resources()]);
    expect(loaded.snapshot.nodes.some((node) => node.id === "generator")).toBe(true);
    expect(resources.dna?.id).toBe("maju");
    expect(resources.assets[0]?.id).toBe("asset-result");

    const prepared = applyV42ResultAction({ board: loaded.baseBoard, resultId: "result", action: "variation" });
    await saveV42Board("project-e2e", prepared.board);

    const reopened = await loadV42Project("project-e2e");
    const target = reopened.baseBoard.nodes.find((node) => node.id === prepared.targetId);
    expect(target?.kind).toBe("image");
    expect(target?.composition).toBe("preserve");
    expect(reopened.baseBoard.nodes.some((node) => node.id === "result" && node.kind === "result_image")).toBe(true);
    expect(reopened.baseBoard.edges).toContainEqual(expect.objectContaining({ source: "generator", target: "result", role: "result" }));
    expect(reopened.baseBoard.edges).toContainEqual(expect.objectContaining({ source: "dna", target: prepared.targetId, role: "identity" }));
    expect(reopened.baseBoard.edges).toContainEqual(expect.objectContaining({ source: "result", target: prepared.targetId, role: "reference" }));

    const projected = canvasBoardToV42(reopened.baseBoard);
    expect(projected.nodes.some((node) => node.id === prepared.targetId && node.kind === "image")).toBe(true);
  });
});
