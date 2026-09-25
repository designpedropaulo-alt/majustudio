import { describe, expect, it } from "vitest";
import fs from "node:fs";

const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas.css", "utf8");

describe("Canvas UI contract", () => {
  it("keeps the approved node palette", () => {
    for (const label of ["Texto", "Imagem", "Vídeo", "Upload", "DNA MAJU", "Nota"]) {
      expect(page).toContain(label);
    }
  });

  it("keeps semantic connection roles", () => {
    for (const role of ["Composição", "Roupa", "Cenário", "Rosto", "Corpo", "Âncora"]) {
      expect(page).toContain(role);
    }
  });

  it("uses infinite-canvas navigation without minimap or mode toolbar", () => {
    expect(css).toContain(".canvasViewport");
    expect(page).not.toContain("Mover canvas");
    expect(page).not.toContain("Selecionar");
    expect(page).not.toContain("minimap");
  });
});
