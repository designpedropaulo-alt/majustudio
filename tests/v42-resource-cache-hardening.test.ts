import fs from "node:fs";
import { describe, expect, it } from "vitest";

const entry = fs.readFileSync("src/server/entry.ts", "utf8");
const wrangler = fs.readFileSync("wrangler.toml", "utf8");
const workflow = fs.readFileSync(".github/workflows/ci.yml", "utf8");

describe("Canvas v42 real-resource delivery hardening", () => {
  it("serves the production Canvas through the Worker with browser caching disabled", () => {
    expect(wrangler).toContain('run_worker_first = ["/api/*", "/canvas-v42-preview.html"]');
    expect(entry).toContain('root.get("/canvas-v42-preview.html"');
    expect(entry).toContain('c.env.ASSETS.fetch(c.req.raw)');
    expect(entry).toContain('Cache-Control", "no-store, no-cache, must-revalidate, max-age=0"');
    expect(entry).toContain('Pragma", "no-cache"');
  });

  it("removes the temporary read-only D1 diagnostic from normal deploys", () => {
    expect(workflow).not.toContain("Diagnose production resource origins");
    expect(workflow).not.toContain("MAJU editorial 01");
  });
});
