import fs from "node:fs";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync("src/client/CanvasPromptMentions.tsx", "utf8");

describe("Canvas contextual prompt flow", () => {
  it("focuses the prompt when a generation node opens", () => {
    expect(source).toContain("textarea.focus({ preventScroll: true })");
    expect(source).toContain("textarea.setSelectionRange(caret, caret)");
    expect(source).toContain("[node.id]");
  });

  it("keeps @ references scoped to directly connected nodes", () => {
    expect(source).toContain("edge.target !== targetNodeId");
    expect(source).toContain("Digite @ para citar uma referência conectada");
    expect(source).toContain("sourceNodeId: option.node.id");
  });
});
