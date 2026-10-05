import { describe, expect, it } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "../src/client/canvas-v42/canvas-v42-adapter";

function node(id: string, kind: CanvasNode["kind"], assetMediaKind?: "image" | "video"): CanvasNode {
  return {
    id, kind, x: 0, y: 0, title: kind, text: "",
    composition: "free", clothes: "free", scene: "free", identity: kind === "dna" ? "maju" : "free",
    assetMediaKind,
  };
}

function merge(nodes: CanvasNode[], snapshot: V42BoardSnapshot) {
  const base: CanvasBoard = { version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes, edges: [], groups: [] };
  return mergeV42IntoCanvasBoard(snapshot, base);
}

describe("Canvas v42 connection roles", () => {
  it("maps DNA and uploaded references into image generation roles", () => {
    const nodes = [node("dna", "dna"), node("upload", "upload", "image"), node("image", "image")];
    const board = merge(nodes, {
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [
        { id: "dna", kind: "dna", x: 0, y: 0, title: "DNA Maju", prompt: "", refs: [], results: [], activeResultIndex: 0 },
        { id: "upload", kind: "upload", x: 0, y: 0, title: "Upload", prompt: "", refs: [], results: [], activeResultIndex: 0 },
        { id: "image", kind: "image", x: 0, y: 0, title: "Imagem", prompt: "", refs: [], results: [], activeResultIndex: 0 },
      ],
      edges: [
        { id: "dna-image", source: "dna", target: "image" },
        { id: "upload-image", source: "upload", target: "image" },
      ],
    });
    expect(board.edges.find((edge) => edge.id === "dna-image")?.role).toBe("identity");
    expect(board.edges.find((edge) => edge.id === "upload-image")?.role).toBe("reference");
  });

  it("maps image anchor and video source into Motion Control", () => {
    const nodes = [node("anchor", "upload", "image"), node("source", "upload", "video"), node("motion", "video_replicate")];
    const snapshotNodes: V42BoardSnapshot["nodes"] = [
      { id: "anchor", kind: "upload", x: 0, y: 0, title: "Anchor", prompt: "", refs: [], results: [], activeResultIndex: 0 },
      { id: "source", kind: "upload", x: 0, y: 0, title: "Source", prompt: "", refs: [], results: [], activeResultIndex: 0 },
      { id: "motion", kind: "video", x: 0, y: 0, title: "Vídeo", prompt: "", refs: [], results: [], activeResultIndex: 0 },
    ];
    const board = merge(nodes, {
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: snapshotNodes,
      edges: [
        { id: "anchor-motion", source: "anchor", target: "motion" },
        { id: "source-motion", source: "source", target: "motion" },
      ],
    });
    expect(board.edges.find((edge) => edge.id === "anchor-motion")?.role).toBe("anchor");
    expect(board.edges.find((edge) => edge.id === "source-motion")?.role).toBe("source");
  });

  it("rejects uploaded video as an Animar image anchor", () => {
    const nodes = [node("video", "upload", "video"), node("animate", "video_animate")];
    const board = merge(nodes, {
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [
        { id: "video", kind: "upload", x: 0, y: 0, title: "Vídeo", prompt: "", refs: [], results: [], activeResultIndex: 0 },
        { id: "animate", kind: "video", x: 0, y: 0, title: "Animar", prompt: "", refs: [], results: [], activeResultIndex: 0 },
      ],
      edges: [{ id: "invalid", source: "video", target: "animate" }],
    });
    expect(board.edges.some((edge) => edge.id === "invalid")).toBe(false);
  });
});
