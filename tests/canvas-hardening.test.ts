import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canConnectCanvasNodes,
  canvasRolesForTarget,
  defaultCanvasEdgeRole,
  defaultCanvasEdgeRoleForNodes,
  parseCanvasBoard,
  type CanvasNodeKind,
} from "../src/shared/canvas";

const kinds: CanvasNodeKind[] = [
  "text", "image", "reference_batch", "upload", "dna", "video_replicate", "video_animate",
  "result_image", "result_batch", "result_video", "note",
];

const allowed: Record<CanvasNodeKind, CanvasNodeKind[]> = {
  text: ["image", "video_replicate", "video_animate"],
  upload: ["image", "video_replicate", "video_animate"],
  reference_batch: ["image"],
  dna: ["image", "video_replicate", "video_animate"],
  image: ["image", "video_replicate", "video_animate"],
  video_replicate: ["result_video"],
  video_animate: ["result_video"],
  result_image: ["image", "video_replicate", "video_animate"],
  result_batch: ["image"],
  result_video: ["video_replicate"],
  note: [],
};

const canvasSource = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const inspectorSource = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const finalCss = fs.readFileSync("src/client/canvas-recovery.css", "utf8");

describe("Canvas hardening audit", () => {
  it("keeps the complete connection compatibility matrix explicit", () => {
    for (const source of kinds) for (const target of kinds) {
      expect(canConnectCanvasNodes(source, target)).toBe(allowed[source].includes(target));
    }
  });

  it("keeps semantic defaults and adds media-aware video roles", () => {
    expect(defaultCanvasEdgeRole("text", "image")).toBe("prompt");
    expect(defaultCanvasEdgeRole("dna", "image")).toBe("identity");
    expect(defaultCanvasEdgeRole("reference_batch", "image")).toBe("batch");
    expect(defaultCanvasEdgeRole("upload", "image")).toBe("reference");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "image" }, { kind: "video_replicate" })).toBe("anchor");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "video" }, { kind: "video_replicate" })).toBe("source");
  });

  it("keeps editable semantic roles for image, animation and motion targets", () => {
    expect(canvasRolesForTarget("image")).toEqual(expect.arrayContaining([
      "reference", "composition", "clothes", "scene", "face", "body", "prompt", "identity", "batch", "frame",
    ]));
    expect(canvasRolesForTarget("video_animate")).toEqual(expect.arrayContaining(["source", "anchor", "reference", "prompt", "identity"]));
    expect(canvasRolesForTarget("video_replicate")).toEqual(expect.arrayContaining(["source", "anchor", "reference", "prompt", "identity"]));
  });

  it("keeps all production node kinds represented by the Canvas renderer", () => {
    for (const kind of ["text", "note", "upload", "reference_batch", "dna", "result_image", "result_batch", "result_video"] as const) {
      expect(canvasSource).toContain(`node.kind === \"${kind}\"`);
    }
    expect(canvasSource).toContain("renderCompactSummary(node");
    expect(canvasSource).toContain("video_animate");
    expect(canvasSource).toContain("video_replicate");
  });

  it("keeps approved inspector controls for image, animation and motion", () => {
    for (const label of ["Modelo", "Qualidade", "Resolução", "Proporção", "Preservação", "Identidade", "Duração", "Movimento", "Orientação", "Conexões"]) {
      expect(inspectorSource).toContain(label);
    }
    expect(inspectorSource).toContain("CanvasImageAnimationControl");
    expect(inspectorSource).toContain("CanvasMotionTransferControl");
  });

  it("recovers legacy boards without orphan edges and repairs media roles", () => {
    const board = parseCanvasBoard({
      version: 2,
      viewport: { x: 10, y: 20, zoom: 0.42 },
      nodes: [
        { id: "photo", kind: "upload", x: 0, y: 0, title: "Upload", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju", assetMediaKind: "image" },
        { id: "video", kind: "video_replicate", x: 10, y: 10, title: "Vídeo", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju" },
        { id: "legacy-bad", kind: "unknown_kind", x: 10, y: 10 },
      ],
      edges: [
        { id: "fixed", source: "photo", target: "video", role: "source" },
        { id: "orphan", source: "legacy-bad", target: "photo", role: "reference" },
      ],
    });

    expect(board?.nodes.map((node) => node.id)).toEqual(["photo", "video"]);
    expect(board?.edges).toEqual([{ id: "fixed", source: "photo", target: "video", role: "anchor" }]);
    expect(board?.viewport.zoom).toBe(0.65);
  });

  it("keeps the final recovery stylesheet focused on graph and overlays", () => {
    expect(canvasSource).toContain('import "./canvas-recovery.css"');
    expect(finalCss).toContain("Final graph + overlay ownership");
    expect(finalCss).toContain("This layer owns menus, ports and edges only");
    expect(finalCss).toContain(".contextualCanvas .studioSelectMenu");
    expect(finalCss).toMatch(/overflow:\s*auto/);
    expect(finalCss).toContain(".canvasPort");
    expect(finalCss).toContain(".canvasEdgePath");
    expect(finalCss).not.toContain(".canvasNodeHeading strong");
    expect(finalCss).not.toContain(".canvasCompactPrompt");
  });
});
