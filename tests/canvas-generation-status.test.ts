import fs from "node:fs";
import { describe, expect, it } from "vitest";

const client = fs.readFileSync("src/client/generation-client.ts", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const animation = fs.readFileSync("src/client/CanvasImageAnimationControl.tsx", "utf8");
const motion = fs.readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");

describe("Canvas generation status UX", () => {
  it("publishes preparing, queued, running, succeeded and failed states from the job client", () => {
    expect(client).toContain('status: "preparing"');
    expect(client).toContain('status: "queued"');
    expect(client).toContain('status: "running"');
    expect(client).toContain('status: "succeeded"');
    expect(client).toContain('status: "failed"');
    expect(client).toContain('stage: "Na fila"');
    expect(client).toContain('stage: "Gerando"');
    expect(client).toContain('stage: "Concluído"');
  });

  it("does not invent intermediate provider progress percentages", () => {
    expect(client).not.toContain('progress: 10');
    expect(client).not.toContain('progress: 25');
    expect(client).not.toContain('progress: 65');
    expect(client).toContain('status: "succeeded", progress: 100');
  });

  it("persists status on animation and Motion source nodes", () => {
    for (const source of [animation, motion]) {
      expect(source).toContain("runStatus:");
      expect(source).toContain("progress:");
      expect(source).toContain("stage:");
      expect(source).toContain("onStatus:");
      expect(source).toContain('runStatus: "failed"');
      expect(source).toContain('runStatus: "completed"');
      expect(source).toContain('node.runStatus === "completed"');
      expect(source).toContain('" · 100%"');
    }
  });

  it("offers visible resume and retry actions after refresh or failure", () => {
    expect(animation).toContain("Retomar animação");
    expect(animation).toContain("Tentar novamente");
    expect(motion).toContain("Retomar Motion Transfer");
    expect(motion).toContain("Tentar novamente");
  });

  it("shows the same lifecycle directly in compact image, animation and Motion cards", () => {
    expect(canvas).toContain("nodePatchForGenerationStatus");
    expect(canvas).toContain("compactGenerationStatus");
    expect(canvas).toContain('runStatus: "failed"');
    expect(canvas).toContain('runStatus: "completed"');
    expect(canvas).toContain('node.runStatus === "completed"');
    expect(canvas).toContain('" · 100%"');
    expect(canvas).toContain("Retomar geração");
    expect(canvas).toContain("Retomar animação");
    expect(canvas).toContain("Retomar Motion Transfer");
    expect(canvas.match(/Tentar novamente/g)?.length).toBe(3);
    expect(canvas.match(/onStatus:/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
