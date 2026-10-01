import fs from "node:fs";
import { describe, expect, it } from "vitest";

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

  it("keeps @ mentions visual and uses user-facing semantic roles", () => {
    expect(mentions).toContain('source: "Movimento"');
    expect(mentions).toContain('anchor: "Âncora"');
    expect(mentions).toContain('{kindLabel(option.node)} · {roleLabel(option.role)}');
    expect(mentions).toContain('aria-label="Referências conectadas"');
    expect(mentionsCss).toContain('grid-template-columns:34px minmax(0,1fr)');
  });
});
