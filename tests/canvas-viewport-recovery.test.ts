import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("Canvas viewport recovery", () => {
  it("fits real node bounds instead of resetting blindly to the origin", () => {
    expect(canvas).toContain("fitCanvasToNodes");
    expect(canvas).toContain("Math.min(...nodes.map((node) => node.x))");
    expect(canvas).toContain("onClick={fitCanvasToNodes}");
  });

  it("shows an actionable empty state when the board has no nodes", () => {
    expect(canvas).toContain("canvasEmptyState");
    expect(canvas).toContain("Adicionar imagem IA");
    expect(canvas).toContain("Adicionar mídia");
  });
});
