import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const generation = readFileSync("src/shared/generation.ts", "utf8");
const imageRoutes = readFileSync("src/server/poyo-image-routes.ts", "utf8");
const videoRoutes = readFileSync("src/server/generation-routes.ts", "utf8");
const mediaRoutes = readFileSync("src/server/canvas-media-routes.ts", "utf8");
const upload = readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const migration = readFileSync("migrations/0016_video_source_frames.sql", "utf8");

describe("PoYo automatic video anchor flow", () => {
  it("creates the automatic anchor with PoYo image instead of ChatGPT", () => {
    expect(generation).toContain('purpose: "video_anchor"');
    expect(generation).toContain('engine: "poyo_image"');
    expect(generation).not.toContain('engine: "chatgpt",\n      prompt: buildAutomaticVideoAnchorPrompt');
  });

  it("extracts and persists one source frame together with each uploaded video", () => {
    expect(upload).toContain("videoFrame(file)");
    expect(upload).toContain('form.append("frame", frame)');
    expect(mediaRoutes).toContain('form.get("frame")');
    expect(mediaRoutes).toContain("canvas_asset_frames");
    expect(migration).toContain("video_asset_id");
    expect(migration).toContain("frame_asset_id");
  });

  it("feeds the stored source frame to PoYo and saves the generated anchor as a canvas input", () => {
    expect(imageRoutes).toContain("canvas_asset_frames");
    expect(imageRoutes).toContain("video_source_frame_required");
    expect(imageRoutes).toContain("MAJU motion anchor");
    expect(imageRoutes).toContain("result_input_asset_id");
    expect(imageRoutes).toContain('request.purpose === "video_anchor"');
  });

  it("lets the video provider wait for and consume the generated anchor dependency", () => {
    expect(videoRoutes).toContain("dependsOnOrdinal");
    expect(videoRoutes).toContain("dependency.status !== \"completed\"");
    expect(videoRoutes).toContain("dependency?.result_input_asset_id");
  });
});
