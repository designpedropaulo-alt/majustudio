import fs from "node:fs";
import { describe, expect, it } from "vitest";

const mediaRoutes = fs.readFileSync("src/server/canvas-media-routes.ts", "utf8");

describe("video upload backend", () => {
  it("measures video duration server-side without requiring a source frame", () => {
    expect(mediaRoutes).toContain("extractIsoDurationSeconds(buffer) ?? clientDuration(form)");
    expect(mediaRoutes).not.toContain('return c.json({ error: "video_source_frame_required" }');
  });
  it("streams Canvas video with byte range support", () => {
    expect(mediaRoutes).toContain('c.req.header("Range")');
    expect(mediaRoutes).toContain('headers.set("Accept-Ranges", "bytes")');
    expect(mediaRoutes).toContain('headers.set("Content-Range"');
    expect(mediaRoutes).toContain("status: 206");
    expect(mediaRoutes).toContain("status: 416");
  });
});
