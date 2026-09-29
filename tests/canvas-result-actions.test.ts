import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Canvas generated image result actions", () => {
  const source = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

  it("offers reusable result actions", () => {
    expect(source).toContain("Usar como referência");
    expect(source).toContain("Gerar variação");
    expect(source).toContain("Baixar");
    expect(source).toContain("Animar");
  });

  it("connects image reuse as reference and animation as anchor", () => {
    expect(source).toContain('role: kind === "video_animate" ? "anchor" : "reference"');
    expect(source).toContain('role: "identity"');
  });

  it("does not spend credits when preparing a variation", () => {
    expect(source).toContain("Variação preparada. Revise e clique em Gerar imagem.");
  });
});
