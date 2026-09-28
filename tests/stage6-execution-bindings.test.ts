import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 execution route bindings", () => {
  it("keeps storage bindings and server-only optional provider configuration", () => {
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8").replace(/\s+/g, "");
    expect(route).toContain("DB:D1Database");
    expect(route).toContain("MEDIA:R2Bucket");
    expect(route).toContain("POYO_API_KEY?:string");
    expect(route).toContain("ENABLE_PAID_IMAGE_PROVIDER?:string");
    expect(route).not.toContain("body.provider");
  });
});
