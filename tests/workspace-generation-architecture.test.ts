import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("workspace generation architecture", () => {
  const routes = fs.readFileSync("src/server/workspace-generation-routes.ts", "utf8");
  const provider = fs.readFileSync("src/server/workspace-image-provider.ts", "utf8");
  const videoProvider = fs.readFileSync("src/server/workspace-video-provider.ts", "utf8");

  it("uses provider task ids and request-driven polling instead of long waitUntil work", () => {
    expect(routes).toContain("provider_task_id");
    expect(routes).toContain("pollWorkspaceImage");
    expect(routes).not.toContain("waitUntil(");
    expect(provider).toContain("submitWorkspaceImage");
    expect(provider).toContain("pollWorkspaceImage");
    expect(videoProvider).toContain("submitWorkspaceVideo");
    expect(videoProvider).toContain("pollWorkspaceVideo");
    expect(routes).toContain("video_animate");
    expect(routes).toContain("video_replicate");
  });

  it("writes generated output to results, Library and workspace result nodes", () => {
    expect(routes).toContain("generation_results");
    expect(routes).toContain("library_assets");
    expect(routes).toContain("generation_provenance");
    expect(routes).toContain("appendResultNode");
  });
});
