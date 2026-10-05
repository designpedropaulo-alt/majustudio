import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import type { GenerationExecutionStatus } from "../src/client/generation-client";
import type { V42BoardSnapshot } from "../src/client/canvas-v42/canvas-v42-adapter";
import { executeV42ImageGeneration } from "../src/client/canvas-v42/canvas-v42-generation";

function node(id: string, kind: CanvasNode["kind"]): CanvasNode {
  return {
    id,
    kind,
    x: 0,
    y: 0,
    title: kind,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "free",
  };
}

describe("Canvas v42 real image generation", () => {
  it("runs xN sequentially on the same generator and keeps every result", async () => {
    const baseBoard: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [node("g1", "image")],
      edges: [],
      groups: [],
    };
    const snapshot: V42BoardSnapshot = {
      viewport: baseBoard.viewport,
      nodes: [{ id: "g1", kind: "image", x: 100, y: 120, title: "Imagem", prompt: "retrato editorial", refs: [], results: [], activeResultIndex: 0 }],
      edges: [],
    };

    const executor = vi.fn(async (args: {
      projectId: string;
      sourceNodeId: string;
      board: CanvasBoard;
      onStatus?: (status: GenerationExecutionStatus) => void;
    }) => {
      const { board, sourceNodeId } = args;
      const count = board.nodes.filter((item) => item.kind === "result_image").length + 1;
      const resultId = `r${count}`;
      const result: CanvasNode = {
        ...node(resultId, "result_image"),
        assetId: `asset-${count}`,
        assetUrl: `/api/assets/asset-${count}`,
        assetMediaKind: "image",
      };
      return {
        board: {
          ...board,
          nodes: [...board.nodes, result],
          edges: [...board.edges, { id: `edge-${count}`, source: sourceNodeId, target: resultId, role: "result" as const }],
        },
        job: { id: `job-${count}`, providerKey: "mock" },
      };
    });

    const output = await executeV42ImageGeneration({
      projectId: "project-1",
      sourceNodeId: "g1",
      quantity: 3,
      snapshot,
      baseBoard,
    }, executor);

    expect(executor).toHaveBeenCalledTimes(3);
    expect(executor.mock.calls[0][0].board.nodes.filter((item: CanvasNode) => item.kind === "result_image")).toHaveLength(0);
    expect(executor.mock.calls[1][0].board.nodes.filter((item: CanvasNode) => item.kind === "result_image")).toHaveLength(1);
    expect(executor.mock.calls[2][0].board.nodes.filter((item: CanvasNode) => item.kind === "result_image")).toHaveLength(2);
    expect(output.snapshot.nodes[0].results.map((item) => item.assetId)).toEqual(["asset-1", "asset-2", "asset-3"]);
    expect(output.board.edges.filter((edge) => edge.role === "result")).toHaveLength(3);
    expect(output.board.nodes.find((item) => item.id === "g1")?.text).toBe("retrato editorial");
    expect(output.board.nodes.find((item) => item.id === "g1")?.imageGenerationConfig).toMatchObject({
      model: "gpt-image-2.5-flare",
      quality: "medium",
      resolution: "1K",
      aspectRatio: "1:1",
    });
  });

  it("keeps real image and video generation isolated behind the croqui bridge", () => {
    const preview = fs.readFileSync("src/client/canvas-v42/preview.tsx", "utf8");
    const page = fs.readFileSync("src/client/canvas-v42/CanvasV42Page.tsx", "utf8");
    const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
    const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
    expect(preview).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(preview).toContain("bridge.generateImage({");
    expect(preview).toContain("generationBusyRef.current");
    expect(page).toContain('target?.kind === "image" && onGenerateImage');
    expect(bridge).toContain("executeV42ImageGeneration");
    expect(bridge).toContain("executeCanvasVideoReplication");
    expect(bridge).toContain("executeCanvasImageAnimation");
    expect(runtime).toContain("runtime.generateVideo({ sourceNodeId: nodeId, snapshot, config })");
  });
});
