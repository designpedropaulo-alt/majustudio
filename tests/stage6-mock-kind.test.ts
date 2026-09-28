import { describe, expect, it } from "vitest";
import { MockImageProvider } from "../src/server/generation-providers";
import type { GenerationRequest } from "../src/shared/generation-execution";

describe("Stage 6 mock provider scope", () => {
  it("supports image only and rejects other generation kinds", async () => {
    const provider = new MockImageProvider();
    await expect(provider.generate({ kind: "video" } as GenerationRequest)).rejects.toThrow("mock_unsupported_kind");
  });
});
