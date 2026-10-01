import fs from "node:fs";
import { describe, expect, it } from "vitest";

const provider = fs.readFileSync("src/server/poyo-image-animation-provider.ts", "utf8");
const routes = fs.readFileSync("src/server/image-animation-routes.ts", "utf8");
const entry = fs.readFileSync("src/server/entry.ts", "utf8");
const client = fs.readFileSync("src/client/CanvasImageAnimationControl.tsx", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const config = fs.readFileSync("src/shared/image-animation-config.ts", "utf8");
const index = fs.readFileSync("index.html", "utf8");

describe("Image animation pipeline", () => {
  it("keeps Kling 3.0 Turbo image-to-video with first-frame image and 3-15 second duration", () => {
    expect(config).toContain('"kling-3.0-turbo/standard"');
    expect(config).toContain('"kling-3.0-turbo/pro"');
    expect(provider).toContain("image_urls: [imageUrl]");
    expect(provider).toContain("duration: config.durationSeconds");
    expect(config).toContain('model.startsWith("seedance-") ? 4 : 3');
    expect(config).toContain("maxAnimationDuration(model)");
  });

  it("adds the approved Seedance family as real video presets", () => {
    expect(config).toContain('"seedance-2.5-preview"');
    expect(config).toContain('"seedance-2.5"');
    expect(config).toContain('"seedance-2-mini"');
    expect(config).toContain('"seedance-2-fast"');
    expect(config).toContain('"seedance-2"');
    expect(config).toContain('model === "seedance-2.5-preview" ? "seedance-2.5" : model');
    expect(provider).toContain("providerModelForImageAnimation");
    expect(provider).toContain("resolution: config.resolution");
    expect(provider).toContain("aspect_ratio: config.aspectRatio");
    expect(inspector).toContain("Seedance 2.5 (Preview)");
    expect(inspector).toContain("Seedance 2.0 Mini");
    expect(inspector).toContain("Seedance 2.0 Fast");
  });

  it("estimates Kling and Seedance credits before generation", () => {
    expect(config).toContain('config.resolution === "1080p" ? 22 : 17');
    expect(config).toContain('config.resolution === "1080p" ? 114 : config.resolution === "720p" ? 63 : 28');
    expect(config).toContain('config.resolution === "1080p" ? 90 : config.resolution === "720p" ? 40 : 20');
    expect(client).toContain("estimatedImageAnimationCredits(config)");
    expect(inspector).toContain("animationRate");
    expect(inspector).toContain('cr/s · ${formatCredits(estimate)} cr');
    expect(inspector).not.toContain("ao gerar");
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

  it("renders animation controls natively inside the React Canvas", () => {
    expect(client).toContain("export function CanvasImageAnimationControl");
    expect(client).toContain("Resolução");
    expect(client).toContain("Duração");
    expect(client).toContain("Movimento");
    expect(client).toContain("Estimativa total");
    expect(client).toContain("Gerar animação");
    expect(canvas).toContain("<CanvasContextInspector");
    expect(inspector).toContain("<CanvasImageAnimationControl");
    expect(canvas).toContain("executeCanvasImageAnimation");
    expect(index).not.toContain("canvas-image-animation.ts");
  });

  it("does not use DOM mutation or parallel localStorage state for animation controls", () => {
    expect(client).not.toContain("MutationObserver");
    expect(client).not.toContain("querySelector");
    expect(client).not.toContain("localStorage");
    expect(client).not.toContain("createRoot");
  });
});
