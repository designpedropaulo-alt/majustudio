import fs from "node:fs";
import { describe, expect, it } from "vitest";

const provider = fs.readFileSync("src/server/poyo-image-animation-provider.ts", "utf8");
const routes = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
const entry = fs.readFileSync("src/server/entry.ts", "utf8");
const config = fs.readFileSync("src/shared/image-animation-config.ts", "utf8");

describe("Image animation pipeline", () => {
  it("keeps Kling 3.0 Turbo image-to-video with first-frame image and controlled duration", () => {
    expect(config).toContain('"kling-3.0-turbo/standard"');
    expect(config).toContain('"kling-3.0-turbo/pro"');
    expect(provider).toContain("image_urls: [imageUrl]");
    expect(provider).toContain("duration: config.durationSeconds");
    expect(config).toContain('model.startsWith("seedance-") ? 4 : 3');
    expect(config).toContain("maxAnimationDuration(model)");
  });
  it("adds the approved Seedance family as real video presets", () => {
    for (const model of ["seedance-2.5-preview", "seedance-2.5", "seedance-2-mini", "seedance-2-fast", "seedance-2"]) expect(config).toContain(`"${model}"`);
    expect(config).toContain('model === "seedance-2.5-preview" ? "seedance-2.5" : model');
    expect(provider).toContain("providerModelForImageAnimation");
    expect(provider).toContain("resolution: config.resolution");
    const routes = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
    expect(routes).toContain('videoEngine: config.model.startsWith("seedance-") ? "seed" : "kling"');
    expect(routes).toContain("imageAnimationModelLabel(config.model)");
    expect(provider).toContain("aspect_ratio: config.aspectRatio");
  });
  it("estimates Kling and Seedance credits before generation", () => {
    expect(config).toContain('config.resolution === "1080p" ? 22 : 17');
    expect(config).toContain('config.resolution === "1080p" ? 114 : config.resolution === "720p" ? 63 : 28');
    expect(config).toContain('config.resolution === "1080p" ? 90 : config.resolution === "720p" ? 40 : 20');
  });
  it("keeps image animation separate from motion transfer", () => {
    expect(routes).toContain('preflight.kind !== "video_animate"');
    expect(routes).toContain('post("/image-animation-jobs"');
    expect(entry).toContain('root.route("/api", imageAnimationRoutes)');
    expect(entry).toContain('root.route("/api", motionTransferRoutes)');
  });
  it("persists animation result to generation results, library and Canvas", () => {
    expect(routes).toContain("INSERT INTO generation_results");
    expect(routes).toContain("INSERT INTO library_assets");
    expect(routes).toContain('kind: "result_video"');
    expect(routes).toContain('title: "Resultado animação"');
    expect(routes).toContain("generation_provenance");
  });
});
