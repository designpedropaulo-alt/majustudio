import { describe, expect, it } from "vitest";
import { getImageProvider } from "../src/server/generation-providers";

describe("Stage 6 provider registry error", () => {
  it("fails closed when selected provider lacks required capability", () => {
    expect(() => getImageProvider({}, ["seed"])).toThrow("provider_not_registered");
    expect(() => getImageProvider({ POYO_API_KEY: "configured", ENABLE_PAID_IMAGE_PROVIDER: "true" }, ["seed"])).toThrow("provider_not_registered");
  });
});
