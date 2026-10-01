import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Canvas Nodes V3", () => {
  it("loads the V3 layer from the Canvas shell owner", () => {
    const recovery = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
    const credits = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(recovery).toContain('@import "./canvas-nodes-v3.css";');
    expect(credits).not.toContain('import "./canvas-nodes-v3.css"');
  });

  it("promotes media nodes and keeps action nodes compact", () => {
    const css = fs.readFileSync("src/client/canvas-nodes-v3.css", "utf8");
    expect(css).toContain("--cv3-media-width: 270px");
    expect(css).toContain("--cv3-action-width: 246px");
    expect(css).toContain(".canvasNode-result_image");
    expect(css).toContain(".canvasNode-video_replicate");
    expect(css).toContain(".canvasNode-text");
  });

  it("keeps credits as a tiny native topbar chip without displacing Voltar", () => {
    const css = fs.readFileSync("src/client/provider-credits.css", "utf8");
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(css).toContain("position: static");
    expect(css).toContain("height: 34px");
    expect(css).toContain("min-width: 58px");
    expect(css).not.toContain("margin-right: 140px");
    expect(css).toContain(".canvasTopButton:last-of-type { order: 3; }");
    expect(card).toContain('document.querySelector<HTMLElement>(".canvasTopActions")');
    expect(card).toContain("credits === null ? \"\" : formatCredits(credits)");
  });
});
