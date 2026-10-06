import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 result dimensions", () => {
  it("keeps result dimensions nullable in storage and provider-driven at runtime", () => {
    const sql = fs.readFileSync("migrations/0019_stage6a_generation_execution.sql", "utf8");
    const route = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    expect(sql).toContain("width INTEGER");
    expect(sql).toContain("height INTEGER");
    expect(route).toContain("width: output.width");
    expect(route).toContain("height: output.height");
  });
});
