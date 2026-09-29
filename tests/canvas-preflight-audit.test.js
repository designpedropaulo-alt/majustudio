import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const motion = readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");
const dnaPreview = readFileSync("src/client/CanvasDnaPreview.tsx", "utf8");
const upload = readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const sharedCanvas = readFileSync("src/shared/canvas.ts", "utf8");

describe("Canvas preflight audit", () => {
  it("does not store instructional copy as real Text node content", () => {
    expect(canvas).toContain('text: ""');
    expect(canvas).toContain('placeholder="Descreva aqui o que você quer criar..."');
  });

  it("renders live DNA data instead of the old fake identity placeholder", () => {
    expect(canvas).toContain("<CanvasDnaPreview />");
    expect(canvas).not.toContain('canvasMediaPlaceholder dna">IDENTIDADE OFICIAL');
    expect(dnaPreview).toContain('fetch("/api/dna/maju")');
    expect(dnaPreview).toContain("profile.identityBoard");
  });

  it("keeps DNA as the identity connection authority for image and video consumers", () => {
    expect(sharedCanvas).toContain('dna: ["image", "video_replicate", "video_animate"]');
    expect(sharedCanvas).toContain('if (source === "dna") return "identity"');
    expect(canvas).toContain("executeCanvasImageGeneration");
    expect(canvas).toContain("runImageGeneration");
    expect(canvas).toContain("Gerar imagem");
    expect(canvas).toContain("CanvasMotionTransferControl");
    expect(canvas).not.toContain("/api/generation-runs");
    expect(canvas).not.toContain("/api/video-quote");
  });

  it("renders actual uploaded, motion-source and saved result media instead of fake cards", () => {
    expect(upload).toContain('assetMediaKind: body.asset.mediaKind');
    expect(upload).toContain('<video className="canvasMediaPreview"');
    expect(motion).toContain('<video className="canvasMediaPreview" src={`/api/assets/${sourceAssetId}/content`}');
    expect(canvas).toContain('<video className="canvasMediaPreview" src={node.assetUrl} controls');
    expect(canvas).not.toContain("RESULTADO DE VÍDEO");
    expect(canvas).not.toContain("VÍDEO DE MOVIMENTO");
    expect(canvas).not.toContain("IMAGEM PARA ANIMAR");
  });
});
