import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const upload = readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const mediaRoutes = readFileSync("src/server/canvas-media-routes.ts", "utf8");
const motion = readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");

describe("video upload, frame extraction and Motion Transfer cost", () => {
  it("uploads video without requiring frame extraction first", () => {
    expect(upload).toContain('form.append("durationSeconds"');
    expect(upload).not.toContain('form.append("frame", frame)');
    expect(mediaRoutes).toContain("extractIsoDurationSeconds(buffer) ?? clientDuration(form)");
    expect(mediaRoutes).not.toContain('return c.json({ error: "video_source_frame_required" }');
  });

  it("stores duration on the Canvas node and shows a total credit estimate", () => {
    expect(upload).toContain("videoDurationSeconds:");
    expect(motion).toContain("sourceNode?.videoDurationSeconds");
    expect(motion).toContain("Estimativa total:");
    expect(motion).toContain("Gerar Motion Transfer · ≈");
  });

  it("extracts a video frame into a separate persisted Canvas node", () => {
    expect(upload).toContain("Extrair frame");
    expect(upload).toContain('title: "Frame extraído"');
    expect(upload).toContain('kind: "upload"');
    expect(upload).toContain("nodes: [...board.nodes, frameNode]");
    expect(upload).toContain("/api/projects/${projectId}/canvas");
  });
});
