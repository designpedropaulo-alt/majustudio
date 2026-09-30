import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canConnectCanvasNodes,
  canvasRolesForTarget,
  defaultCanvasEdgeRole,
  parseCanvasBoard,
  type CanvasNodeKind,
} from "../src/shared/canvas";

const kinds: CanvasNodeKind[] = [
  "text",
  "image",
  "reference_batch",
  "upload",
  "dna",
  "video_replicate",
  "video_animate",
  "result_image",
  "result_batch",
  "result_video",
  "note",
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
    for (const source of kinds) {
      for (const target of kinds) {
        expect(canConnectCanvasNodes(source, target)).toBe(allowed[source].includes(target));
      }
    }
  });

  it("keeps semantic default roles for the main creative flows", () => {
    expect(defaultCanvasEdgeRole("text", "image")).toBe("prompt");
    expect(defaultCanvasEdgeRole("dna", "image")).toBe("identity");
    expect(defaultCanvasEdgeRole("reference_batch", "image")).toBe("batch");
    expect(defaultCanvasEdgeRole("upload", "image")).toBe("reference");
    expect(defaultCanvasEdgeRole("image", "video_animate")).toBe("anchor");
    expect(defaultCanvasEdgeRole("result_image", "video_replicate")).toBe("anchor");
    expect(defaultCanvasEdgeRole("upload", "video_replicate")).toBe("source");
    expect(defaultCanvasEdgeRole("video_animate", "result_video")).toBe("result");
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
    expect(canvasSource).toContain("image");
  });

  it("keeps approved inspector controls for image, animation and motion", () => {
    for (const label of ["Modelo", "Qualidade", "Resolução", "Proporção", "Preservação", "Identidade", "Duração", "Movimento", "Orientação", "Conexões"]) {
      expect(inspectorSource).toContain(label);
    }
    expect(inspectorSource).toContain("CanvasImageAnimationControl");
    expect(inspectorSource).toContain("CanvasMotionTransferControl");
  });

  it("recovers legacy boards without keeping orphan edges", () => {
    const board = parseCanvasBoard({
      version: 2,
      viewport: { x: 10, y: 20, zoom: 0.8 },
      nodes: [
        { id: "ok", kind: "upload", x: 0, y: 0, title: "Upload", text: "", composition: "free", clothes: "free", scene: "free", identity: "maju" },
        { id: "legacy-bad", kind: "unknown_kind", x: 10, y: 10 },
      ],
      edges: [
        { id: "orphan", source: "legacy-bad", target: "ok", role: "reference" },
      ],
    });

    expect(board?.nodes.map((node) => node.id)).toEqual(["ok"]);
    expect(board?.edges).toEqual([]);
  });

  it("keeps global density and mobile safeguards in the final loaded stylesheet", () => {
    expect(canvasSource).toContain('import "./canvas-recovery.css"');
    expect(finalCss).toContain(".contextualCanvas .canvasNodeHeader");
    expect(finalCss).toContain("font-size: 8px");
    expect(finalCss).toContain(".contextualCanvas .canvasActionButton");
    expect(finalCss).toContain("font-size: 7px");
    expect(finalCss).toContain("@media (max-width: 760px)");
    expect(finalCss).toContain(".contextualCanvas .canvasContextInspector");
    expect(finalCss).toContain("max-width: calc(100vw - 20px)");
    expect(finalCss).toContain(".contextualCanvas .canvasInspectorPopover");
  });
});
