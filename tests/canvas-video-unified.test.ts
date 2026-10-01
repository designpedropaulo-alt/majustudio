import fs from "node:fs";
import { describe, expect, it } from "vitest";

const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const polish = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");

describe("Canvas unified video product", () => {
  it("keeps one visible video composer while legacy kinds stay internal", () => {
    expect(inspector).toContain('ariaLabel="Modelo de vídeo"');
    expect(inspector).toContain('Kling 3.0 Motion Control');
    expect(inspector).toContain('Kling 3.0 Turbo');
    expect(inspector).toContain('Seedance 2.5');
    expect(inspector).toContain('kind: "video_replicate"');
    expect(inspector).toContain('kind: "video_animate"');
    expect(inspector).toContain("const isVideo = isAnimation || isMotion");
  });

  it("normalizes connected media roles whenever the selected video model changes", () => {
    expect(inspector).toContain("normalizeVideoEdges");
    expect(inspector).toContain("videoRoleForSource");
    expect(inspector).toContain('if (mediaKind === "image") return "anchor"');
    expect(inspector).toContain('if (mediaKind === "video") return motionMode ? "source" : "reference"');
    expect(inspector).toContain("edges: normalizeVideoEdges(board, node.id, motionMode)");
  });

  it("assigns new attachments by their real media type", () => {
    expect(inspector).toContain('const role: CanvasEdge["role"] = isImage ? "reference" : videoRoleForSource(uploadNode, isMotion)');
    expect(inspector).toContain('"Vídeo conectado como Movimento"');
    expect(inspector).toContain('"Imagem conectada como Âncora"');
  });

  it("keeps the visible mode language simple", () => {
    expect(inspector).toContain("canvasV4VideoModeHint");
    expect(inspector).toContain("Âncora + Movimento");
    expect(inspector).toContain("Âncora → vídeo");
    expect(polish).toContain(".canvasV4VideoModeHint");
  });
});
