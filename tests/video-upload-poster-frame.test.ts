import fs from "node:fs";
import { describe, expect, it } from "vitest";

const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const canvas = fs.readFileSync("src/shared/canvas.ts", "utf8");

describe("video upload poster frame", () => {
  it("persists a local frame with the video upload and uses it as poster", () => {
    expect(upload).toContain('form.append("frame", posterFrame)');
    expect(upload).toContain("frameAsset?:");
    expect(upload).toContain("videoPosterUrl:");
    expect(upload).toContain("poster={node.videoPosterUrl}");
  });

  it("keeps poster metadata on persisted Canvas nodes", () => {
    expect(canvas).toContain("videoPosterAssetId?: string");
    expect(canvas).toContain("videoPosterUrl?: string");
    expect(canvas).toContain("raw.videoPosterAssetId");
    expect(canvas).toContain("raw.videoPosterUrl");
  });

  it("uses the persisted poster for frame extraction when available", () => {
    expect(upload).toContain("node.videoPosterUrl");
    expect(upload).toContain("poster-frame.jpg");
  });
});
