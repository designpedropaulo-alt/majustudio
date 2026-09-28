import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { MockImageProvider } from "../src/server/generation-providers";
import type { GenerationRequest } from "../src/shared/generation-execution";

describe("Stage 6 result media type", () => {
  it("mock persists image/png consistently", async () => {
    const output = await new MockImageProvider().generate({ kind: "image", prompt: "x" } as GenerationRequest);
    expect(output.mimeType).toBe("image/png");
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("httpMetadata:{contentType:output.mimeType}");
  });
});
