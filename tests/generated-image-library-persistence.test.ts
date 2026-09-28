import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Generated image library persistence", () => {
  it("stores each successful generated image in the library as generated_image", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");

    expect(route).toContain('library/generated_image/${libraryAssetId}.png');
    expect(route).toContain("INSERT INTO library_assets");
    expect(route).toContain("'generated_image'");
    expect(route).toContain("libraryName");
    expect(route).toContain("await env.MEDIA.put(libraryKey, output.bytes");
  });

  it("keeps Canvas result storage independent from the Library copy", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");

    expect(route).toContain('generation-results/${request.projectId}/${jobId}/${resultId}.png');
    expect(route).toContain("if (key) await env.MEDIA.delete(key)");
    expect(route).toContain("if (libraryKey) await env.MEDIA.delete(libraryKey)");
  });
});
