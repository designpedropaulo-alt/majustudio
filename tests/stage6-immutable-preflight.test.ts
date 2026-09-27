import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Stage 6 immutable preflight execution", () => {
  it("builds request from persisted preflight snapshot rather than live Canvas inputs", () => {
    const source = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    expect(source).toContain("SELECT snapshot_json FROM generation_preflights");
    expect(source).toContain("JSON.parse(row.snapshot_json)");
    expect(source).toContain("prompt:preflight.prompt");
    expect(source).toContain("preflight};");
    expect(source).not.toContain("readDna(");
  });
});
