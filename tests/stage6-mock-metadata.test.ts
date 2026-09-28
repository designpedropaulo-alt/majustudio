import { describe, expect, it } from "vitest";
import { MockImageProvider } from "../src/server/generation-providers";
import type { GenerationRequest } from "../src/shared/generation-execution";

describe("Stage 6 mock metadata", () => {
  it("marks mock outputs explicitly for audit", async () => {
    const output = await new MockImageProvider().generate({ kind: "image", prompt: "abc" } as GenerationRequest);
    expect(output.metadata.mock).toBe(true);
    expect(output.metadata.promptLength).toBe(3);
  });
});
