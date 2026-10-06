import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6 provider registry errors", () => {
  it("fails closed when the real provider is not configured", () => {
    expect(() => getImageProvider({}, ["image.textToImage"])).toThrow("provider_not_configured");
  });

  it("fails closed when the configured provider lacks a required capability", () => {
    expect(() => getImageProvider({
      POYO_API_KEY: "configured",
      ENABLE_PAID_IMAGE_PROVIDER: "true",
    }, ["seed"])).toThrow("provider_not_registered");
  });
});
