import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("workspace generation architecture", () => {
  const routes = fs.readFileSync("src/server/workspace-generation-routes.ts", "utf8");
  const provider = fs.readFileSync("src/server/workspace-image-provider.ts", "utf8");
  const videoProvider = fs.readFileSync("src/server/workspace-video-provider.ts", "utf8");
  const canvasPage = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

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

  it("checks cancellation before polling image and video providers", () => {
    const videoStart = routes.indexOf("async function refreshVideoJob");
    const videoEnd = routes.indexOf("async function refreshJob", videoStart);
    const videoBlock = routes.slice(videoStart, videoEnd);
    expect(videoBlock.indexOf("cancel_requested")).toBeGreaterThan(-1);
    expect(videoBlock.indexOf("cancel_requested")).toBeLessThan(videoBlock.indexOf("pollWorkspaceVideo"));

    const imageStart = routes.indexOf("async function refreshJob");
    const imageEnd = routes.indexOf("async function startVideoGeneration", imageStart);
    const imageBlock = routes.slice(imageStart, imageEnd);
    expect(imageBlock.indexOf("cancel_requested")).toBeGreaterThan(-1);
    expect(imageBlock.indexOf("cancel_requested")).toBeLessThan(imageBlock.indexOf("pollWorkspaceImage"));
  });

  it("exposes cancel and retry controls without mutating the failed generation node", () => {
    expect(canvasPage).toContain("/generation-jobs/");
    expect(canvasPage).toContain("/cancel");
    expect(canvasPage).toContain("Tentar novamente");
    expect(canvasPage).toContain("inheritedFromNodeId");
  });

  it("writes generated output to results, Library and workspace result nodes", () => {
    expect(routes).toContain("generation_results");
    expect(routes).toContain("library_assets");
    expect(routes).toContain("generation_provenance");
    expect(routes).toContain("appendResultNode");
  });
});
