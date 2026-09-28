import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 Canvas execution integration", () => {
  it("connects the image action to preflight and generation jobs instead of the reset placeholder", () => {
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    const client = fs.readFileSync("src/client/generation-client.ts", "utf8");
    expect(canvas).toContain("executeCanvasImageGeneration");
    expect(canvas).toContain("runImageGeneration");
    expect(canvas).not.toContain("Geração ainda não configurada. A Etapa 6 foi zerada para reconstrução.");
    expect(client).toContain('fetch("/api/generation-preflights"');
    expect(client).toContain('fetch("/api/generation-jobs"');
    expect(client).toContain("parseCanvasBoard");
  });
});
