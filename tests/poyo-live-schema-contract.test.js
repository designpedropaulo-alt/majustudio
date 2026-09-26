import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const provider = readFileSync("src/server/poyo.ts", "utf8");
const video = readFileSync("src/shared/video.ts", "utf8");

describe("PoYo live schema contract", () => {
  it("uses GPT Image 2.5 Sunburst image_urls contract", () => {
    expect(provider).toContain('POYO_IMAGE_MODEL = "gpt-image-2.5-sunburst"');
    expect(provider).toContain("providerInput.image_urls = imageUrls");
    expect(provider).toContain(".map(publicProviderMediaUrl)");
  });

  it("uses the required Kling motion-control fields", () => {
    expect(provider).toContain("image_urls: [anchorUrl]");
    expect(provider).toContain("video_urls: [sourceVideoUrl]");
    expect(provider).toContain('character_orientation: "video"');
    expect(video).toContain("estimatedCredits: 8");
  });

  it("uses Seedance reference fields for motion replication", () => {
    expect(provider).toContain("reference_image_urls: [anchorUrl]");
    expect(provider).toContain("reference_video_urls: [sourceVideoUrl]");
    expect(provider).toContain('aspect_ratio: "auto"');
  });

  it("sends required Kling image-to-video fields", () => {
    expect(provider).toContain("sound: false");
    expect(provider).toContain('aspect_ratio: "9:16"');
  });
});
