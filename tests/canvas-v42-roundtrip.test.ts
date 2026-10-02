import { afterEach, describe, expect, it, vi } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { loadV42Project, saveV42Project } from "../src/client/canvas-v42/canvas-v42-store";

function node(id: string, kind: CanvasNode["kind"], x = 0, y = 0): CanvasNode {
  return {
    id,
    kind,
    x,
    y,
    title: kind,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "free",
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Canvas v42 real-board roundtrip", () => {
  it("loads, edits, saves and reloads without losing result/unknown data", async () => {
    const generator: CanvasNode = {
      ...node("g1", "image", 120, 80),
      text: "prompt original",
      imageGenerationConfig: {
        model: "gpt-image-2.5-sunburst",
        quality: "medium",
        resolution: "1K",
        aspectRatio: "4:5",
      },
      runId: "job-1",
      runStatus: "completed",
      progress: 100,
      stage: "Concluído",
    };
    const result: CanvasNode = {
      ...node("r1", "result_image", 420, 80),
      assetId: "asset-1",
      assetUrl: "/api/assets/asset-1",
      assetMediaKind: "image",
      runStatus: "completed",
    };
    const note: CanvasNode = {
      ...node("n1", "note", 30, 30),
      title: "Nota preservada",
      text: "não controlada pelo v42",
    };

    let serverBoard: CanvasBoard = {
      version: 2,
      viewport: { x: 10, y: 20, zoom: 0.9 },
      nodes: [generator, result, note],
      edges: [{ id: "result-edge", source: "g1", target: "r1", role: "result" }],
      groups: [],
    };

    const requests: Array<{ method: string; url: string }> = [];

    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      requests.push({ method, url });

      if (url !== "/api/projects/project-roundtrip/canvas") {
        return new Response("not found", { status: 404 });
      }

      if (method === "GET") {
        return Response.json({ board: serverBoard });
      }

      if (method === "PUT") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { board?: CanvasBoard };
        if (!body.board) return new Response("bad request", { status: 400 });
        serverBoard = body.board;
        return Response.json({ ok: true });
      }

      return new Response("method not allowed", { status: 405 });
    }));

    const loaded = await loadV42Project("project-roundtrip");
    expect(loaded.snapshot.nodes).toHaveLength(1);
    expect(loaded.snapshot.nodes[0]).toMatchObject({
      id: "g1",
      kind: "image",
      x: 120,
      y: 80,
      prompt: "prompt original",
    });
    expect(loaded.snapshot.nodes[0].results).toHaveLength(1);
    expect(loaded.snapshot.nodes[0].results[0].assetId).toBe("asset-1");

    const editedSnapshot = {
      ...loaded.snapshot,
      // Keep the test inside the canonical persisted zoom range (0.65..1.0).
      viewport: { x: 33, y: 44, zoom: 0.95 },
      nodes: loaded.snapshot.nodes.map((item) => item.id === "g1"
        ? { ...item, x: 260, y: 190, prompt: "prompt editado no v42" }
        : item),
    };

    await saveV42Project({
      projectId: "project-roundtrip",
      snapshot: editedSnapshot,
      baseBoard: loaded.baseBoard,
    });

    const reloaded = await loadV42Project("project-roundtrip");
    const reloadedGenerator = reloaded.baseBoard.nodes.find((item) => item.id === "g1");
    const reloadedResult = reloaded.baseBoard.nodes.find((item) => item.id === "r1");
    const reloadedNote = reloaded.baseBoard.nodes.find((item) => item.id === "n1");
    const resultEdge = reloaded.baseBoard.edges.find((edge) => edge.id === "result-edge");

    expect(reloadedGenerator).toMatchObject({
      x: 260,
      y: 190,
      text: "prompt editado no v42",
      runId: "job-1",
      runStatus: "completed",
      progress: 100,
      stage: "Concluído",
      imageGenerationConfig: generator.imageGenerationConfig,
    });
    expect(reloadedResult).toMatchObject({
      id: "r1",
      kind: "result_image",
      assetId: "asset-1",
      assetUrl: "/api/assets/asset-1",
      assetMediaKind: "image",
    });
    expect(reloadedNote).toMatchObject({
      id: "n1",
      kind: "note",
      title: "Nota preservada",
      text: "não controlada pelo v42",
    });
    expect(resultEdge).toMatchObject({
      source: "g1",
      target: "r1",
      role: "result",
    });
    expect(reloaded.baseBoard.viewport).toEqual({ x: 33, y: 44, zoom: 0.95 });
    expect(reloaded.snapshot.nodes[0]).toMatchObject({ x: 260, y: 190, prompt: "prompt editado no v42" });
    expect(reloaded.snapshot.nodes[0].results[0].assetId).toBe("asset-1");

    expect(requests.map((request) => request.method)).toEqual(["GET", "PUT", "GET"]);
  });
});
