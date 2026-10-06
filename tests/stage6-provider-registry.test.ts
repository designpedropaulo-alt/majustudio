import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6 provider registry", () => {
  it("fails closed without production provider configuration", () => {
    expect(() => getImageProvider()).toThrow("provider_not_configured");
  });

  it("resolves the real provider only when explicitly enabled with a credential", () => {
    expect(getImageProvider({
      POYO_API_KEY: "configured",
      ENABLE_PAID_IMAGE_PROVIDER: "true",
    }).key).toBe("poyo-gpt-image-2.5");
  });
});
