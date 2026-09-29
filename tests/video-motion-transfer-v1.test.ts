import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { DEFAULT_MOTION_VIDEO_CONFIG, estimatedMotionCredits, parseMotionVideoGenerationConfig } from "../src/shared/video-generation-config";
import { parseCanvasBoard } from "../src/shared/canvas";

describe("Motion Transfer V1", () => {
  it("locks the PoYo Kling 3.0 Motion Control contract", () => {
    expect(DEFAULT_MOTION_VIDEO_CONFIG).toEqual({
      model: "kling-3.0-motion-control",
      resolution: "720p",
      characterOrientation: "video",
    });
    expect(estimatedMotionCredits(5, "720p")).toBe(45);
    expect(estimatedMotionCredits(5, "1080p")).toBe(75);
    expect(parseMotionVideoGenerationConfig(DEFAULT_MOTION_VIDEO_CONFIG)).toEqual(DEFAULT_MOTION_VIDEO_CONFIG);
  });

  it("persists motion settings on Canvas replicate nodes", () => {
    const board = parseCanvasBoard({
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [{
        id: "motion", kind: "video_replicate", x: 0, y: 0, title: "Motion", text: "",
        composition: "free", clothes: "free", scene: "free", identity: "maju",
        videoGenerationConfig: { model: "kling-3.0-motion-control", resolution: "1080p", characterOrientation: "image" },
      }],
      edges: [],
    });
    expect(board?.nodes[0].videoGenerationConfig).toEqual({ model: "kling-3.0-motion-control", resolution: "1080p", characterOrientation: "image" });
  });

  it("mounts provider-neutral video execution and keeps animation on a distinct component and endpoint", () => {
    const entry = fs.readFileSync("src/server/entry.ts", "utf8");
    const route = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");
    const provider = fs.readFileSync("src/server/poyo-motion-transfer-provider.ts", "utf8");
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    const animation = fs.readFileSync("src/client/generation-client.ts", "utf8");
    expect(entry).toContain("motionTransferRoutes");
    expect(entry).not.toMatch(/poyo/i);
    expect(route).toContain('preflight.kind !== "video_replicate"');
    expect(route).toContain("'video'");
    expect(route).toContain("result_video");
    expect(provider).toContain('readonly key = "poyo-kling-3.0-motion-control"');
    expect(provider).toContain("image_urls");
    expect(provider).toContain("video_urls");
    expect(canvas).toContain("CanvasMotionTransferControl");
    expect(canvas).toContain("CanvasImageAnimationControl");
    expect(animation).toContain('fetch("/api/video-generation-jobs"');
    expect(animation).toContain('fetch("/api/image-animation-jobs"');
  });

  it("does not run a provider when merely preparing the Canvas", () => {
    const component = fs.readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");
    expect(component).toContain("executeCanvasVideoReplication");
    expect(component).toContain("onClick={() => void run()}");
    expect(component).not.toContain("useEffect(() => void run");
  });
});
