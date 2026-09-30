import fs from "node:fs";
import { describe, expect, it } from "vitest";

const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const canvas = fs.readFileSync("src/shared/canvas.ts", "utf8");

describe("video upload poster frame", () => {
  it("does not block video upload on local poster extraction", () => {
    expect(upload).toContain('form.append("file", file)');
    expect(upload).not.toContain('form.append("frame", posterFrame)');
    expect(upload).toContain("frameAsset?:");
    expect(upload).toContain("videoPosterUrl:");
    expect(upload).toContain("poster={node.videoPosterUrl}");
  });

  it("keeps optional poster metadata on persisted Canvas nodes", () => {
    expect(canvas).toContain("videoPosterAssetId?: string");
    expect(canvas).toContain("videoPosterUrl?: string");
    expect(canvas).toContain("raw.videoPosterAssetId");
    expect(canvas).toContain("raw.videoPosterUrl");
  });

  it("uses the persisted poster for manual frame extraction when available", () => {
    expect(upload).toContain("node.videoPosterUrl");
    expect(upload).toContain("poster-frame.jpg");
    expect(upload).toContain("extractFrameFromVideo");
  });
});
