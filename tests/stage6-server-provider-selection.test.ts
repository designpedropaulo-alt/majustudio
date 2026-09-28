import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 provider selection", () => {
  it("orchestrator resolves provider server-side from environment", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("getImageProvider({");
    expect(route).toContain("POYO_API_KEY:env.POYO_API_KEY");
    expect(route).toContain("ENABLE_PAID_IMAGE_PROVIDER:env.ENABLE_PAID_IMAGE_PROVIDER");
    expect(route).not.toContain("body.provider");
  });
});
