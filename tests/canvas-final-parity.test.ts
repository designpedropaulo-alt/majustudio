import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("clean Canvas final parity", () => {
  const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
  const routes = fs.readFileSync("src/server/workspace-generation-routes.ts", "utf8");
  const videoProvider = fs.readFileSync("src/server/workspace-video-provider.ts", "utf8");

  it("keeps keyboard selection shortcuts in the React Canvas", () => {
    expect(page).toContain('event.key === "Escape"');
    expect(page).toContain('event.key !== "Delete" && event.key !== "Backspace"');
    expect(page).toContain("isEditableTarget(event.target)");
    expect(page).toContain('type: "removeNode"');
    expect(page).toContain("selectedNodeId");
  });

  it("exposes real provider-backed model, quality and video controls", () => {
    expect(page).toContain("IMAGE_MODELS");
    expect(page).toContain("IMAGE_QUALITIES");
    expect(page).toContain("IMAGE_ASPECT_RATIOS");
    expect(page).toContain("IMAGE_ANIMATION_MODELS");
    expect(page).toContain("MOTION_VIDEO_RESOLUTIONS");
    expect(page).toContain("MOTION_CHARACTER_ORIENTATIONS");
    expect(page).toContain("Kling 3.0 · Motion Control");
  });

  it("uses the same shared credit functions as providers", () => {
    expect(page).toContain("estimatedImageCredits");
    expect(page).toContain("estimatedImageAnimationCredits");
    expect(page).toContain("estimatedMotionCredits");
    expect(routes).toContain("snapshot.settings.image.model");
    expect(routes).toContain("snapshot.settings.image.quality");
    expect(videoProvider).toContain("config.model");
    expect(videoProvider).toContain("config.characterOrientation");
  });
});
