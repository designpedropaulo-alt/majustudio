import { describe, expect, it } from "vitest";
import { quoteVideo } from "../src/shared/video";

describe("video quote contract", () => {
  it("quotes Kling motion by the live 720p request tier", () => {
    expect(quoteVideo({ mode: "video_replicate", engine: "kling", durationSeconds: 9 }).estimatedCredits).toBe(8);
  });

  it("quotes Seed motion using output plus reference-video billed seconds", () => {
    expect(quoteVideo({ mode: "video_replicate", engine: "seed", durationSeconds: 10 }).estimatedCredits).toBe(250);
  });

  it("quotes Kling image animation only for 5s or 10s with sound disabled", () => {
    expect(quoteVideo({ mode: "video_animate", engine: "kling", durationSeconds: 5 }).estimatedCredits).toBe(65);
    expect(quoteVideo({ mode: "video_animate", engine: "kling", durationSeconds: 10 }).estimatedCredits).toBe(130);
    expect(() => quoteVideo({ mode: "video_animate", engine: "kling", durationSeconds: 6 })).toThrow("kling_animate_duration_must_be_5_or_10");
  });

  it("quotes Seed image animation without video-input discount and requires whole seconds", () => {
    expect(quoteVideo({ mode: "video_animate", engine: "seed", durationSeconds: 10 }).estimatedCredits).toBe(240);
    expect(() => quoteVideo({ mode: "video_animate", engine: "seed", durationSeconds: 4.5 })).toThrow("seed_animate_duration_out_of_range");
  });
});
