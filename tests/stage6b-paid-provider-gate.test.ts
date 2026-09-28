import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6B paid-provider gate", () => {
  it("does not enable paid execution from a credential alone", () => {
    expect(getImageProvider({ POYO_API_KEY: "configured" }).key).toBe("mock-image-v1");
  });

  it("requires explicit enablement and a credential together", () => {
    expect(getImageProvider({ ENABLE_PAID_IMAGE_PROVIDER: "true" }).key).toBe("mock-image-v1");
    expect(getImageProvider({ ENABLE_PAID_IMAGE_PROVIDER: "true", POYO_API_KEY: "configured" }).key).toBe("poyo-gpt-image-2.5");
  });
});
