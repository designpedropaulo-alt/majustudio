import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 result media type", () => {
  it("persists the real provider mime type consistently", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("httpMetadata:{contentType:output.mimeType}");
    expect(route).toContain("mime_type");
    expect(route).not.toContain("mock-image-v1");
  });
});
