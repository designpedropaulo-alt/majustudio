import fs from "node:fs";
import { describe, expect, it } from "vitest";

const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const mediaRoutes = fs.readFileSync("src/server/canvas-media-routes.ts", "utf8");
const mediaCss = fs.readFileSync("src/client/canvas-media.css", "utf8");
const motion = fs.readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");

describe("video upload, frame extraction and Motion Transfer cost", () => {
  it("uploads the original video directly without requiring frame extraction first", () => {
    expect(upload).toContain('form.append("file", file)');
    expect(upload).toContain('stage: isVideo ? "Enviando vídeo original" : "Preparando upload"');
    expect(upload).not.toContain('form.append("frame", frame)');
    expect(mediaRoutes).toContain("extractIsoDurationSeconds(buffer) ?? clientDuration(form)");
    expect(mediaRoutes).not.toContain('return c.json({ error: "video_source_frame_required" }');
  });

  it("stores server-measured duration on the Canvas node and shows a total credit estimate", () => {
    expect(upload).toContain("videoDurationSeconds:");
    expect(upload).toContain("body.asset.durationSeconds");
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
    expect(upload).toContain('waitForVideo(video, "loadeddata"');
  });

  it("streams Canvas video with byte range support", () => {
    expect(mediaRoutes).toContain('c.req.header("Range")');
    expect(mediaRoutes).toContain('headers.set("Accept-Ranges", "bytes")');
    expect(mediaRoutes).toContain('headers.set("Content-Range"');
    expect(mediaRoutes).toContain("status: 206");
    expect(mediaRoutes).toContain("status: 416");
  });

  it("spaces upload and frame extraction actions", () => {
    expect(upload).toContain('className="canvasActionRow"');
    expect(mediaCss).toContain(".canvasActionRow");
    expect(mediaCss).toContain("gap: 8px");
  });
});
