import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("Generated image Library backfill", () => {
  it("backfills existing generation results without regenerating them", () => {
    const sql = fs.readFileSync("migrations/0022_backfill_generated_library.sql", "utf8");

    expect(sql).toContain("FROM generation_results gr");
    expect(sql).toContain("'generated_image'");
    expect(sql).toContain("WHERE la.r2_key = gr.r2_key");
  });

  it("protects shared generation result blobs when a backfilled Library entry is deleted", () => {
    const sql = fs.readFileSync("migrations/0022_backfill_generated_library.sql", "utf8");

    expect(sql).toContain("protect_generation_result_r2_cleanup");
    expect(sql).toContain("BEFORE INSERT ON storage_cleanup_queue");
    expect(sql).toContain("gr.r2_key = NEW.r2_key");
    expect(sql).toContain("RAISE(IGNORE)");
  });
});
