import fs from "node:fs";
import { describe, expect, it } from "vitest";

const provider = fs.readFileSync("src/server/poyo-image-animation-provider.ts", "utf8");
const routes = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
const entry = fs.readFileSync("src/server/entry.ts", "utf8");
const client = fs.readFileSync("src/client/canvas-image-animation.ts", "utf8");
const index = fs.readFileSync("index.html", "utf8");

describe("Image animation pipeline", () => {
  it("uses Kling 3.0 Turbo image-to-video with first-frame image and 3-15 second duration", () => {
    expect(provider).toContain('"kling-3.0-turbo/standard"');
    expect(provider).toContain('"kling-3.0-turbo/pro"');
    expect(provider).toContain("image_urls: [imageUrl]");
    expect(provider).toContain("duration: config.durationSeconds");
    expect(provider).toContain("durationSeconds < 3 || durationSeconds > 15");
  });

  it("estimates Standard 720p at 17 credits/s and Pro 1080p at 22 credits/s", () => {
    expect(provider).toContain('config.resolution === "1080p" ? 22 : 17');
    expect(client).toContain('config.resolution === "1080p" ? 22 : 17');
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

  it("keeps animation controls implemented but does not bootstrap the unsafe DOM enhancer globally", () => {
    expect(client).toContain('modelKey.textContent = "Modelo"');
    expect(client).toContain('resolutionKey.textContent = "Resolução"');
    expect(client).toContain('durationKey.textContent = "Duração"');
    expect(client).toContain('movementKey.textContent = "Movimento"');
    expect(client).toContain("Estimativa total");
    expect(client).toContain("Gerar animação");
    expect(index).not.toContain('/src/client/canvas-image-animation.ts');
  });
});
