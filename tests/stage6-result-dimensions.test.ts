import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { MockImageProvider } from "../src/server/generation-providers";
import type { GenerationRequest } from "../src/shared/generation-execution";

describe("Stage 6 result dimensions", () => {
  it("allows dimensions nullable for future media while mock supplies them", async () => {
    const sql = fs.readFileSync("migrations/0019_stage6a_generation_execution.sql", "utf8");
    expect(sql).toContain("width INTEGER");
    expect(sql).toContain("height INTEGER");
    const output = await new MockImageProvider().generate({ kind: "image", prompt: "x" } as GenerationRequest);
    expect(output.width).toBe(1);
    expect(output.height).toBe(1);
  });
});
