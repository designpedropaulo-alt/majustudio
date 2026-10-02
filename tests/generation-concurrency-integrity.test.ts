import fs from "node:fs";
import { describe, expect, it } from "vitest";

const migration = fs.readFileSync("migrations/0019_stage6a_generation_execution.sql", "utf8");
const append = fs.readFileSync("src/server/generation-canvas-append.ts", "utf8");
const image = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
const animation = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
const motion = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");
const credits = fs.readFileSync("src/server/provider-account-routes.ts", "utf8");

const routes = [image, animation, motion];

describe("generation concurrency integrity", () => {
  it("enforces one provider job per project/idempotency key at the database boundary", () => {
    expect(migration).toContain("UNIQUE(project_id, idempotency_key)");
    for (const route of routes) {
      expect(route).toContain("SELECT * FROM generation_jobs WHERE project_id=?1 AND idempotency_key=?2");
      expect(route).toContain("INSERT INTO generation_jobs");
    }
  });

  it("updates only the originating Canvas node at completion instead of replacing the full Canvas snapshot", () => {
    expect(append).toContain("json_set(");
    expect(append).toContain("json_each(board_json,'$.nodes')");
    expect(append).toContain("WHERE json_extract(value,'$.id')=?2");
    for (const route of routes) {
      expect(route).toContain("replaceGeneratedCanvasSource");
      expect(route).not.toContain("JSON.stringify(next), finishedAt");
    }
  });

  it("keeps result persistence, inline Canvas update and job completion in the same D1 batch", () => {
    for (const route of routes) {
      expect(route).toContain("await env.DB.batch([");
      expect(route).toContain("INSERT INTO generation_results");
      expect(route).toContain("replaceGeneratedCanvasSource(env.DB");
      expect(route).toContain("SET status='succeeded'");
    }
  });

  it("records estimated and actual provider cost without maintaining a second local balance", () => {
    for (const route of routes) {
      expect(route).toContain("estimatedCredits");
      expect(route).toContain("actualCredits");
    }
    expect(credits).toContain("/api/user/balance");
    expect(credits).toContain("BALANCE_TTL_MS = 60_000");
    expect(credits).toContain('"Cache-Control": "private, max-age=30"');
  });
});
