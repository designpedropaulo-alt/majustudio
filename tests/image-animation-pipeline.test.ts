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
  it("uses Kling 3.0 Turbo image-to-video with first-frame image and 3-15 second duration", () => {
    expect(config).toContain('"kling-3.0-turbo/standard"');
    expect(config).toContain('"kling-3.0-turbo/pro"');
    expect(provider).toContain("image_urls: [imageUrl]");
    expect(provider).toContain("duration: config.durationSeconds");
    expect(config).toContain("durationSeconds < 3 || durationSeconds > 15");
  });

  it("estimates Standard 720p at 17 credits/s and Pro 1080p at 22 credits/s", () => {
    expect(config).toContain('config.resolution === "1080p" ? 22 : 17');
    expect(client).toContain("estimatedImageAnimationCredits(config)");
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
