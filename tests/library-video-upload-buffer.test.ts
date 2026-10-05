import fs from "node:fs";
import { describe, expect, it } from "vitest";

const route = fs.readFileSync("src/server/library-upload-routes.ts", "utf8");
const entry = fs.readFileSync("src/server/entry.ts", "utf8");

describe("Library video upload buffering", () => {
  it("writes library uploads to R2 using a known buffer instead of a File stream", () => {
    expect(route).toContain("const buffer = await file.arrayBuffer()");
    expect(route).toContain("await c.env.MEDIA.put(key, buffer");
    expect(route).not.toContain("file.stream()");
  });

  it("keeps video uploads classified by MIME or extension and preserves metadata", () => {
    expect(route).toContain("inferLibraryMediaKind(file.name, file.type)");
    expect(route).toContain('if (kind === "video" && mediaKind !== "video")');
    expect(route).toContain("file.size > 50 * 1024 * 1024");
    expect(route).toContain('contentType: file.type || "application/octet-stream"');
    expect(route).toContain("duration_seconds");
  });

  it("mounts the buffered upload route before the legacy app route", () => {
    expect(entry.indexOf('root.route("/api", libraryUploadRoutes)')).toBeLessThan(entry.indexOf('root.route("/", app)'));
  });
});
