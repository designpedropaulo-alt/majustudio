import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { generationReadiness } from "../src/server/generation-readiness-routes";

describe("real generation readiness", () => {
  it("fails closed by default and never exposes a credential", () => {
    expect(generationReadiness({})).toEqual({
      provider: "poyo",
      credentialConfigured: false,
      image: {
        enabled: false,
        ready: false,
        fallback: "mock-image-v1",
        models: ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"],
        defaultModel: "gpt-image-2.5-flare",
      },
      video: {
        enabled: false,
        ready: false,
        motionControl: false,
        motionControlModel: "kling-3.0-motion-control",
        imageToVideo: false,
        imageToVideoModels: [
          "kling-3.0-turbo/standard",
          "kling-3.0-turbo/pro",
          "seedance-2.5-preview",
          "seedance-2.5",
          "seedance-2",
          "seedance-2-fast",
          "seedance-2-mini",
        ],
        defaultImageToVideoModel: "kling-3.0-turbo/standard",
      },
    });
  });

  it("requires both the explicit gate and a credential", () => {
    expect(generationReadiness({ POYO_API_KEY: "secret", ENABLE_PAID_IMAGE_PROVIDER: "true", ENABLE_PAID_VIDEO_PROVIDER: "true" })).toMatchObject({
      credentialConfigured: true,
      image: {
        enabled: true,
        ready: true,
        fallback: null,
        defaultModel: "gpt-image-2.5-flare",
      },
      video: {
        enabled: true,
        ready: true,
        motionControl: true,
        motionControlModel: "kling-3.0-motion-control",
        imageToVideo: true,
        defaultImageToVideoModel: "kling-3.0-turbo/standard",
      },
    });
    expect(generationReadiness({ POYO_API_KEY: "secret", ENABLE_PAID_VIDEO_PROVIDER: "false" }).video.ready).toBe(false);
  });

  it("blocks video job creation before contacting a paid provider when disabled", () => {
    const motion = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");
    const animation = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
    const entry = fs.readFileSync("src/server/entry.ts", "utf8");
    const wrangler = fs.readFileSync("wrangler.toml", "utf8");
    expect(motion).toContain('if (!paidVideoReady(c.env)) return c.json({ error: "paid_video_provider_disabled" }, 503)');
    expect(animation).toContain('if (!paidVideoReady(c.env)) return c.json({ error: "paid_video_provider_disabled" }, 503)');
    expect(entry).toContain('root.route("/api", generationReadinessRoutes)');
    expect(wrangler).toContain("ENABLE_PAID_IMAGE_PROVIDER = ");
    expect(wrangler).toContain("ENABLE_PAID_VIDEO_PROVIDER = ");
  });
});
