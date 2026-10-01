import fs from "node:fs";
import { describe, expect, it } from "vitest";

const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const polishCss = fs.readFileSync("src/client/canvas-v4-polish.css", "utf8");
const select = fs.readFileSync("src/client/StudioSelect.tsx", "utf8");
const selectCss = fs.readFileSync("src/client/studio-select.css", "utf8");
const mentions = fs.readFileSync("src/client/CanvasPromptMentions.tsx", "utf8");
const mentionsCss = fs.readFileSync("src/client/canvas-prompt-mentions.css", "utf8");

describe("Canvas composer final polish", () => {
  it("shows the purpose of compact composer controls", () => {
    expect(select).toContain('data-label={ariaLabel}');
    expect(selectCss).toContain('content: attr(data-label)');
    expect(selectCss).toContain('.canvasV4Composer .studioSelectTrigger > span:first-child');
  });

  it("keeps image and video model selection always available", () => {
    expect(inspector).toContain('ariaLabel="Modelo de imagem"');
    expect(inspector).toContain('ariaLabel="Modelo de vídeo"');
    expect(inspector).toContain('VIDEO_MODEL_OPTIONS');
    expect(polishCss).toContain('.canvasV4Control.model');
    expect(polishCss).toContain('flex:1 1 100% !important');
    expect(polishCss).toContain('flex-wrap:wrap !important');
  });

  it("never hides generation actions behind horizontal composer overflow", () => {
    expect(polishCss).toContain('overflow:visible !important');
    expect(polishCss).toContain('border-radius:10px !important');
    expect(polishCss).not.toContain('border-radius:999px !important');
    expect(polishCss).toContain('overflow-y:auto !important');
  });

  it("shows compact exact credit values instead of prose", () => {
    expect(inspector).toContain('cr/s · ${formatCredits(estimate)} cr');
    expect(inspector).toContain('${formatCredits(estimate)} cr · ${formatCredits(estimate)} cr');
    expect(inspector).not.toContain('cr. · ao gerar');
  });

  it("keeps @ mentions visual and uses user-facing semantic roles", () => {
    expect(mentions).toContain('source: "Movimento"');
    expect(mentions).toContain('anchor: "Âncora"');
    expect(mentions).toContain('{kindLabel(option.node)} · {roleLabel(option.role)}');
    expect(mentions).toContain('aria-label="Referências conectadas"');
    expect(mentionsCss).toContain('grid-template-columns:34px minmax(0,1fr)');
  });
});
