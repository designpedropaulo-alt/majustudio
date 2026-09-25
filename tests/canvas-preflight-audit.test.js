import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const dnaPreview = readFileSync("src/client/CanvasDnaPreview.tsx", "utf8");
const upload = readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const generation = readFileSync("src/shared/generation.ts", "utf8");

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

  it("makes the DNA edge authoritative for the generation snapshot", () => {
    expect(generation).toContain("hasConnectedDna");
    expect(generation).toContain('edge.role === "identity"');
    expect(generation).toContain('identity: usesDna ? "maju" : "free"');
    expect(generation).toContain("const dnaSnapshot = usesDna ? dna : null");
  });

  it("renders actual uploaded and generated media instead of fake video cards", () => {
    expect(upload).toContain('assetMediaKind: body.asset.mediaKind');
    expect(upload).toContain('<video className="canvasMediaPreview"');
    expect(canvas).toContain('<video className="canvasMediaPreview" src={`/api/assets/${replicateSource}/content`}');
    expect(canvas).toContain('<video className="canvasMediaPreview" src={node.assetUrl} controls');
    expect(canvas).not.toContain("RESULTADO DE VÍDEO");
    expect(canvas).not.toContain("VÍDEO DE MOVIMENTO");
    expect(canvas).not.toContain("IMAGEM PARA ANIMAR");
  });
});
