import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6 provider registry", () => {
  it("resolves providers outside the Canvas contract", () => {
    expect(getImageProvider().key).toBe("mock-image-v1");
    expect(getImageProvider({ POYO_API_KEY: "configured", ENABLE_PAID_IMAGE_PROVIDER: "true" }).key).toBe("poyo-gpt-image-2.5");
  });
});
