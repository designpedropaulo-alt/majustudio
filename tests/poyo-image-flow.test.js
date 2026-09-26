import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const provider = readFileSync("src/server/poyo.ts", "utf8");
const routes = readFileSync("src/server/poyo-image-routes.ts", "utf8");
const entry = readFileSync("src/server/entry.ts", "utf8");
const generation = readFileSync("src/shared/generation.ts", "utf8");
const migration = readFileSync("migrations/0015_poyo_image_engine.sql", "utf8");

describe("PoYo image generation flow", () => {
  it("uses GPT Image 2.5 Sunburst with the selected 2K medium profile", () => {
    expect(provider).toContain('POYO_IMAGE_MODEL = "gpt-image-2.5-sunburst"');
    expect(provider).toContain('POYO_IMAGE_QUALITY = "medium"');
    expect(provider).toContain('POYO_IMAGE_RESOLUTION = "2K"');
    expect(provider).toContain('POYO_IMAGE_ESTIMATED_CREDITS = 5.99');
    expect(provider).toContain('output_format: "png"');
    expect(provider).toContain("image_urls");
  });

  it("routes still images directly through PoYo instead of the local ChatGPT Agent", () => {
    expect(generation).toContain('if (sourceNode.kind === "image") return "poyo_image"');
    expect(entry).toContain('root.route("/api", poyoImageRoutes)');
    expect(routes).toContain('request.engine !== "poyo_image"');
    expect(routes).toContain("provider.submitImage");
    expect(routes).toContain("provider.getTask");
    expect(routes).toContain("saveProviderImage");
    expect(migration).toContain("'poyo_image'");
  });

  it("keeps the canonical Identity Board first and caps PoYo references at 16", () => {
    expect(routes).toContain("request.dna?.authorityAssetIds.identityBoard");
    expect(routes).toContain("poyo_image_reference_limit_exceeded");
    expect(provider).toContain("imageUrls.length > 16");
  });

  it("does balance preflight and persists real provider credits", () => {
    expect(routes).toContain("provider.getBalance()");
    expect(routes).toContain("poyo_insufficient_credits");
    expect(routes).toContain("actual_credits=?2");
    expect(routes).toContain("task.creditsAmount");
  });
});
