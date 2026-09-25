import { describe, expect, it } from "vitest";
import { quoteVideo } from "../src/shared/video";

describe("video quote contract", () => {
  it("quotes Kling motion by the real source duration", () => {
    expect(quoteVideo({ mode: "video_replicate", engine: "kling", durationSeconds: 9 }).estimatedCredits).toBe(72);
  });

  it("quotes Seed motion with video-input pricing", () => {
    expect(quoteVideo({ mode: "video_replicate", engine: "seed", durationSeconds: 10 }).estimatedCredits).toBe(144);
  });

  it("quotes Kling image animation only for 5s or 10s", () => {
    expect(quoteVideo({ mode: "video_animate", engine: "kling", durationSeconds: 5 }).estimatedCredits).toBe(65);
    expect(quoteVideo({ mode: "video_animate", engine: "kling", durationSeconds: 10 }).estimatedCredits).toBe(130);
    expect(() => quoteVideo({ mode: "video_animate", engine: "kling", durationSeconds: 6 })).toThrow("kling_animate_duration_must_be_5_or_10");
  });

  it("quotes Seed image animation without video-input discount", () => {
    expect(quoteVideo({ mode: "video_animate", engine: "seed", durationSeconds: 10 }).estimatedCredits).toBe(240);
  });
});
