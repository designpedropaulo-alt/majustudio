import { describe, expect, it } from "vitest";
import fs from "node:fs";

const image = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
const motion = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");
const animation = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
const client = fs.readFileSync("src/client/generation-client.ts", "utf8");
const operations = fs.readFileSync("src/server/operations-routes.ts", "utf8");
const productionOps = fs.readFileSync("migrations/0027_production_operations.sql", "utf8");
const wrangler = fs.readFileSync("wrangler.toml", "utf8");

describe("Stage 6 real generation E2E contract", () => {
  it("keeps paid image and video execution explicitly enabled in production configuration", () => {
    expect(wrangler).toContain('ENABLE_PAID_IMAGE_PROVIDER = "true"');
    expect(wrangler).toContain('ENABLE_PAID_VIDEO_PROVIDER = "true"');
  });

  it("persists generated image bytes to durable result storage and the Library", () => {
    expect(image).toContain("await env.MEDIA.put(key, output.bytes");
    expect(image).toContain("await env.MEDIA.put(libraryKey, output.bytes");
    expect(image).toContain("INSERT INTO generation_results");
    expect(image).toContain("INSERT INTO library_assets");
    expect(image).toContain("INSERT INTO generation_provenance");
    expect(image).toContain("appendGeneratedCanvasResult");
    expect(image).toContain("status='succeeded'");
  });

  it("persists image-to-video and Motion Control outputs through the same durable layers", () => {
    for (const route of [motion, animation]) {
      expect(route).toContain("await env.MEDIA.put");
      expect(route).toContain("INSERT INTO generation_results");
      expect(route).toContain("INSERT INTO library_assets");
      expect(route).toContain("generation_provenance");
      expect(route).toContain("appendGeneratedCanvasResult");
      expect(route).toContain("status='succeeded'");
    }
  });

  it("records estimated and actual credits from durable result metadata", () => {
    expect(productionOps).toContain("CREATE TABLE IF NOT EXISTS studio_credit_usage");
    expect(productionOps).toContain("CREATE TRIGGER IF NOT EXISTS record_generation_credit_usage");
    expect(productionOps).toContain("$.estimatedCredits");
    expect(productionOps).toContain("$.actualCredits");
  });

  it("keeps failed executions auditable and cleans partially written image blobs", () => {
    expect(image).toContain("await env.MEDIA.delete(key)");
    expect(image).toContain("await env.MEDIA.delete(libraryKey)");
    expect(image).toContain("status='failed',error_code=");
    expect(productionOps).toContain("CREATE TRIGGER IF NOT EXISTS audit_generation_failure");
  });

  it("resumes interrupted browser sessions from the durable job instead of creating a replacement", () => {
    expect(client).toContain('const ACTIVE_GENERATION_PREFIX = "majustudio-active-generation"');
    expect(client).toContain("resumeActiveGeneration");
    expect(client).toContain("if (resumed) return resumed");
    expect(client).toContain("fetchJob(active.jobId)");
    expect(client).toContain("board: await reloadCanvas(args.projectId)");
  });

  it("exposes a protected cancellation request contract without pretending it is provider hard-cancel", () => {
    expect(operations).toContain('post("/generation-jobs/:id/cancel"');
    expect(operations).toContain("UPDATE generation_jobs SET cancel_requested=1");
    expect(productionOps).toContain("ADD COLUMN cancel_requested INTEGER NOT NULL DEFAULT 0");
  });
});
