import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const entry = readFileSync("src/server/entry.ts", "utf8");
const canvasRoutes = readFileSync("src/server/canvas-routes.ts", "utf8");
const preflightRoutes = readFileSync("src/server/generation-preflight-routes.ts", "utf8");
const migration = readFileSync("migrations/0018_stage6_core_v1.sql", "utf8");
const canvasMedia = readFileSync("src/server/canvas-media-routes.ts", "utf8");

describe("Stage 6 core V1", () => {
  it("restores Canvas persistence outside of generation-provider code", () => {
    expect(entry).toContain("canvasRoutes");
    expect(canvasRoutes).toContain('canvasRoutes.get("/projects/:id/canvas"');
    expect(canvasRoutes).toContain('canvasRoutes.put("/projects/:id/canvas"');
    expect(canvasRoutes).toContain("project_canvases");
    expect(canvasRoutes).not.toMatch(/poyo|chatgpt|agent/i);
  });

  it("restores video source-frame metadata required by Canvas uploads", () => {
    expect(canvasMedia).toContain("canvas_asset_frames");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS canvas_asset_frames");
    expect(migration).toContain("idx_canvas_asset_frames_frame");
  });

  it("persists immutable provider-neutral preflight snapshots", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS generation_preflights");
    expect(preflightRoutes).toContain("snapshot_json");
    expect(preflightRoutes).toContain("MEDIA.head");
    expect(preflightRoutes).toContain("dna_authority_assets");
    expect(preflightRoutes).toContain("identityBoardAssetId");
    expect(preflightRoutes).toContain("provider: null");
  });
});
