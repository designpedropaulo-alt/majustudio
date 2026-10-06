import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6B paid-provider gate", () => {
  it("fails closed when only a credential is configured", () => {
    expect(() => getImageProvider({ POYO_API_KEY: "configured" })).toThrow("provider_not_configured");
  });

  it("fails closed when only the gate is enabled", () => {
    expect(() => getImageProvider({ ENABLE_PAID_IMAGE_PROVIDER: "true" })).toThrow("provider_not_configured");
  });

  it("requires the gate and credential together", () => {
    expect(getImageProvider({
      ENABLE_PAID_IMAGE_PROVIDER: "true",
      POYO_API_KEY: "configured",
    }).key).toBe("poyo-gpt-image-2.5");
  });
});
