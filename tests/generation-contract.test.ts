import { describe, expect, it } from "vitest";
import { buildImageGenerationRequest, isCanvasBoard, normalizeGenerationProgress } from "../src/shared/generation";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";

function node(id: string, kind: CanvasNode["kind"], text = ""): CanvasNode {
  return {
    id,
    kind,
    x: 0,
    y: 0,
    title: kind,
    text,
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
  };
}

describe("image generation contract", () => {
  it("builds an immutable snapshot from the image node and incoming edges", () => {
    const text = node("text-1", "text", "Retrato editorial em luz natural");
    const image = node("image-1", "image", "Preservar sardas e textura realista");
    image.composition = "preserve";
    image.clothes = "replace";

    const board: CanvasBoard = {
      version: 1,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [text, image],
      edges: [{ id: "edge-1", source: text.id, target: image.id, role: "prompt" }],
    };

    const request = buildImageGenerationRequest({
      projectId: "project-1",
      sourceNode: image,
      board,
      dna: {
        profileId: "maju",
        traits: { face: "canonical" },
        rules: ["preservar identidade"],
        authorityAssetIds: { face: "face-1", halfBody: null, fullBody: "body-1", back: null },
      },
      now: "2026-09-25T06:30:00.000Z",
    });

    expect(request.prompt).toContain("Preservar sardas");
    expect(request.prompt).toContain("Retrato editorial");
    expect(request.controls.composition).toBe("preserve");
    expect(request.controls.clothes).toBe("replace");
    expect(request.references).toEqual([
      expect.objectContaining({ sourceNodeId: "text-1", role: "prompt", text: "Retrato editorial em luz natural" }),
    ]);
    expect(request.dna?.authorityAssetIds.face).toBe("face-1");
    expect(request.createdAt).toBe("2026-09-25T06:30:00.000Z");
  });

  it("omits DNA when identity is free", () => {
    const image = node("image-1", "image", "Teste");
    image.identity = "free";
    const board: CanvasBoard = { version: 1, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [image], edges: [] };
    const request = buildImageGenerationRequest({ projectId: "p", sourceNode: image, board, dna: null });
    expect(request.dna).toBeNull();
  });

  it("rejects non-image source nodes", () => {
    const text = node("text-1", "text", "Teste");
    const board: CanvasBoard = { version: 1, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [text], edges: [] };
    expect(() => buildImageGenerationRequest({ projectId: "p", sourceNode: text, board, dna: null })).toThrow("source_node_must_be_image");
  });

  it("normalizes progress into 0-100", () => {
    expect(normalizeGenerationProgress(-4)).toBe(0);
    expect(normalizeGenerationProgress(47.6)).toBe(48);
    expect(normalizeGenerationProgress(140)).toBe(100);
    expect(normalizeGenerationProgress("oops")).toBeNull();
  });

  it("recognizes Canvas V1 boards", () => {
    expect(isCanvasBoard({ version: 1, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [] })).toBe(true);
    expect(isCanvasBoard({ version: 2, viewport: {}, nodes: [], edges: [] })).toBe(false);
  });
});
