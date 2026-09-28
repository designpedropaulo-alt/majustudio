import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6 provider default safety", () => {
  it("keeps deterministic mock as the default provider", () => {
    expect(getImageProvider().key).toBe("mock-image-v1");
    expect(getImageProvider({ POYO_API_KEY: "configured-but-not-enabled" }).key).toBe("mock-image-v1");
  });

  it("selects the external provider only when explicitly enabled with a key", () => {
    expect(getImageProvider({ POYO_API_KEY: "test-key", ENABLE_PAID_IMAGE_PROVIDER: "true" }).key).toBe("poyo-gpt-image-2.5");
  });
});
