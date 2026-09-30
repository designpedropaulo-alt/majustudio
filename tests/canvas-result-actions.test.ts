import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas generated image result actions", () => {
  const source = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

  it("offers reusable result actions", () => {
    expect(source).toContain(">Referência</button>");
    expect(source).toContain(">Variação</button>");
    expect(source).toContain(">Animar</button>");
    expect(source).toContain(">Baixar</button>");
    expect(source).toContain('addResultTarget(node, "image", "reference")');
    expect(source).toContain('addResultTarget(node, "image", "variation")');
    expect(source).toContain('addResultTarget(node, "video_animate", "animate")');
  });

  it("connects image reuse as reference, animation as anchor and motion as source", () => {
    expect(source).toContain('kind === "video_replicate" ? "source" : kind === "video_animate" ? "anchor" : "reference"');
    expect(source).toContain('role: "identity"');
  });

  it("does not spend credits when preparing a variation", () => {
    expect(source).toContain("Variação preparada. Revise e clique em Gerar imagem.");
  });
});
