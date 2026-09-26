import { describe, expect, it } from "vitest";
import { buildGenerationRequests, normalizeGenerationProgress } from "../src/shared/generation";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";

function node(id: string, kind: CanvasNode["kind"], text = ""): CanvasNode {
  return { id, kind, x: 0, y: 0, title: kind, text, composition: "free", clothes: "free", scene: "free", identity: "maju" };
}

const dna = {
  profileId: "maju" as const,
  traits: { face: "canonical" },
  rules: ["preservar identidade"],
  authorityAssetIds: {
    identityBoard: "board-1",
    faceClose: ["face-1", "face-2"],
    expressionAngle: ["expression-1"],
    fullBody: ["body-1"],
    back: ["back-1"],
  },
};

describe("generation orchestration contract", () => {
  it("builds one PoYo image item for normal image generation with connected DNA and multiple references", () => {
    const text = node("t", "text", "Troque a roupa");
    const identity = node("dna", "dna");
    const refA = { ...node("r1", "upload"), assetId: "a1" };
    const refB = { ...node("r2", "upload"), assetId: "a2" };
    const image = node("img", "image", "Preserve o cenário");
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [text, identity, refA, refB, image],
      edges: [
        { id: "e0", source: identity.id, target: image.id, role: "identity" },
        { id: "e1", source: text.id, target: image.id, role: "prompt" },
        { id: "e2", source: refA.id, target: image.id, role: "composition" },
        { id: "e3", source: refB.id, target: image.id, role: "clothes" },
      ],
    };
    const built = buildGenerationRequests({ projectId: "p", sourceNode: image, board, dna, now: "2026-09-25T10:00:00.000Z" });
    expect(built.run.kind).toBe("image_single");
    expect(built.run.engine).toBe("poyo_image");
    expect(built.items).toHaveLength(1);
    expect(built.items[0].purpose).toBe("output");
    expect(built.items[0].references.map((r) => r.role)).toEqual(["composition", "clothes"]);
    expect(built.items[0].prompt).toContain("Troque a roupa");
    expect(built.items[0].prompt).toContain("Preserve o cenário");
    expect(built.items[0].controls.identity).toBe("maju");
    expect(built.items[0].dna?.authorityAssetIds.identityBoard).toBe("board-1");
    expect(built.items[0].dna?.authorityAssetIds.faceClose).toEqual(["face-1", "face-2"]);
  });

  it("does not inject MAJU DNA when the DNA node is not connected", () => {
    const text = node("t", "text", "Retrato em luz natural");
    const image = node("img", "image");
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [text, image],
      edges: [{ id: "e1", source: text.id, target: image.id, role: "prompt" }],
    };
    const built = buildGenerationRequests({ projectId: "p", sourceNode: image, board, dna });
    expect(built.items[0].engine).toBe("poyo_image");
    expect(built.items[0].controls.identity).toBe("free");
    expect(built.items[0].dna).toBeNull();
  });

  it("maps ten batch references to ten independent PoYo image items", () => {
    const batch = node("batch", "reference_batch");
    batch.referenceItems = Array.from({ length: 10 }, (_, index) => ({
      id: `item-${index + 1}`,
      name: `${index + 1}.jpg`,
      assetId: `asset-${index + 1}`,
      assetUrl: `/asset-${index + 1}`,
      role: "reference" as const,
      instruction: index === 1 ? "trocar a roupa" : "",
    }));
    const text = node("t", "text", "Substituir pela MAJU");
    const identity = node("dna", "dna");
    const image = node("img", "image");
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [batch, text, identity, image],
      edges: [
        { id: "e0", source: identity.id, target: image.id, role: "identity" },
        { id: "e1", source: batch.id, target: image.id, role: "batch" },
        { id: "e2", source: text.id, target: image.id, role: "prompt" },
      ],
    };
    const built = buildGenerationRequests({ projectId: "p", sourceNode: image, board, dna });
    expect(built.run.kind).toBe("image_batch");
    expect(built.run.itemCount).toBe(10);
    expect(built.items).toHaveLength(10);
    expect(built.items[1].prompt).toContain("trocar a roupa");
    expect(built.items.every((item) => item.engine === "poyo_image")).toBe(true);
    expect(built.items.every((item) => item.dna?.authorityAssetIds.identityBoard === "board-1")).toBe(true);
  });

  it("creates an automatic PoYo image anchor before motion transfer when no anchor is connected", () => {
    const upload = { ...node("u", "upload"), assetId: "video-1" };
    const replicate = node("vr", "video_replicate", "Preservar o look do vídeo");
    replicate.videoEngine = "kling";
    replicate.videoDurationSeconds = 8;
    replicate.estimatedCredits = 64;
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [upload, replicate],
      edges: [{ id: "e1", source: upload.id, target: replicate.id, role: "source" }],
    };
    const built = buildGenerationRequests({ projectId: "p", sourceNode: replicate, board, dna });
    expect(built.run.engine).toBe("poyo_kling");
    expect(built.items).toHaveLength(2);
    expect(built.items[0].purpose).toBe("video_anchor");
    expect(built.items[0].engine).toBe("poyo_image");
    expect(built.items[1].purpose).toBe("output");
    expect(built.items[1].dependsOnOrdinal).toBe(0);
    expect(built.items[1].video?.anchorMode).toBe("automatic");
    expect(built.items[1].video?.sourceVideoAssetId).toBe("video-1");
  });

  it("uses a manually connected image as the motion anchor without creating an automatic anchor item", () => {
    const upload = { ...node("u", "upload"), assetId: "video-1" };
    const anchor = { ...node("ri", "result_image"), assetId: "image-1" };
    const replicate = node("vr", "video_replicate");
    replicate.videoEngine = "seed";
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [upload, anchor, replicate],
      edges: [
        { id: "e1", source: upload.id, target: replicate.id, role: "source" },
        { id: "e2", source: anchor.id, target: replicate.id, role: "anchor" },
      ],
    };
    const built = buildGenerationRequests({ projectId: "p", sourceNode: replicate, board, dna });
    expect(built.run.engine).toBe("poyo_seed");
    expect(built.items).toHaveLength(1);
    expect(built.items[0].video?.anchorMode).toBe("manual");
    expect(built.items[0].video?.anchorAssetId).toBe("image-1");
  });

  it("keeps image animation as a direct PoYo request", () => {
    const image = { ...node("ri", "result_image"), assetId: "image-1" };
    const animate = node("va", "video_animate");
    animate.videoEngine = "seed";
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [image, animate],
      edges: [{ id: "e1", source: image.id, target: animate.id, role: "anchor" }],
    };
    const built = buildGenerationRequests({ projectId: "p", sourceNode: animate, board, dna });
    expect(built.run.engine).toBe("poyo_seed");
    expect(built.items).toHaveLength(1);
    expect(built.items[0].purpose).toBe("output");
    expect(built.items[0].video?.anchorAssetId).toBe("image-1");
  });

  it("normalizes progress into 0-100", () => {
    expect(normalizeGenerationProgress(-4)).toBe(0);
    expect(normalizeGenerationProgress(47.6)).toBe(48);
    expect(normalizeGenerationProgress(140)).toBe(100);
    expect(normalizeGenerationProgress("oops")).toBeNull();
  });
});
