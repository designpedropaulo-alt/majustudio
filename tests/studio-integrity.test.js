import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const main = readFileSync("src/client/main.tsx", "utf8");
const home = readFileSync("src/client/HomeWorkspace.tsx", "utf8");
const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const contextualInspector = readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const canvasCss = readFileSync("src/client/canvas.css", "utf8");
const packageJson = readFileSync("package.json", "utf8");
const server = readFileSync("src/server/index.ts", "utf8");
const canvasMedia = readFileSync("src/server/canvas-media-routes.ts", "utf8");
const cleanup = readFileSync("src/server/storage-cleanup.ts", "utf8");
const cleanupMigration = readFileSync("migrations/0013_storage_cleanup_queue.sql", "utf8");

describe("Studio structural integrity", () => {
  it("does not ship the obsolete Canvas V1 boundary document", () => {
    expect(existsSync("CANVAS_V1_NOTES.md")).toBe(false);
  });

  it("uses real Home state instead of seeded fake counters and creation cards", () => {
    const homeSources = `${main}\n${home}`;
    expect(homeSources).not.toContain("Beach editorial");
    expect(homeSources).not.toContain("Lifestyle indoor");
    expect(homeSources).not.toContain("TikTok Shop");
    expect(homeSources).not.toContain(">142<");
    expect(main).toContain("HomeWorkspace");
    expect(home).toContain('fetch("/api/library")');
    expect(home).toContain('fetch("/api/projects")');
  });

  it("restores the active project after browser reload", () => {
    expect(main).toContain('const NAVIGATION_KEY = "majustudio-navigation-v1"');
    expect(main).toContain("stored.projectId");
    expect(main).toContain("setActiveProject(project)");
    expect(main).toContain('setPage("canvas")');
  });

  it("keeps Recentes functional instead of exposing a disabled filter", () => {
    expect(main).toContain('type ProjectFilter = "all" | "recent"');
    expect(main).toContain('setProjectFilter("recent")');
    expect(main).not.toContain('type="button" disabled>Recentes');
  });

  it("uses one reusable StudioSelect implementation", () => {
    expect(contextualInspector).toContain('import { StudioSelect } from "./StudioSelect"');
    expect(canvas).not.toContain("function StudioSelect(");
    expect(contextualInspector).not.toContain("function StudioSelect(");
    expect(canvasCss).not.toContain(".canvasSelect {");
    expect(canvasCss).not.toContain(".canvasSelectButton");
    expect(canvasCss).not.toContain(".canvasSelectMenu");
  });

  it("removes superseded Canvas placeholder and quick-asset styles", () => {
    expect(canvasCss).not.toContain("canvasMediaPlaceholder");
    expect(canvasCss).not.toContain("canvasQuickAsset");
    expect(canvasCss).not.toContain("canvasQuickThumb");
    expect(canvasCss).not.toContain("canvasPaletteDivider");
  });

  it("durably queues R2 cleanup before D1 ownership is removed", () => {
    expect(cleanupMigration).toContain("CREATE TABLE storage_cleanup_queue");
    expect(cleanup).toContain("queueStorageCleanup");
    expect(cleanup).toContain("drainStorageCleanupQueue");
    expect(server).toContain("queueStorageCleanup(c.env.DB, asset.r2_key");
    expect(server).toContain("queueStorageCleanup(c.env.DB, row.r2_key");
    expect(canvasMedia).toContain("queueStorageCleanup(c.env.DB, row.r2_key");
  });

  it("fails the audit when an unreachable source file appears", () => {
    expect(packageJson).toContain('"audit:dead-files": "node scripts/dead-files-audit.mjs"');
    expect(packageJson).toContain("npm run audit:dead-files");
  });
});
