export type VideoMode = "video_replicate" | "video_animate";
export type VideoEngine = "kling" | "seed";

export type VideoQuote = {
  mode: VideoMode;
  engine: VideoEngine;
  provider: "poyo";
  model: string;
  resolution: "720p";
  durationSeconds: number;
  estimatedCredits: number;
};

export function quoteVideo(input: { mode: VideoMode; engine: VideoEngine; durationSeconds: number }): VideoQuote {
  const duration = Number(input.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("invalid_video_duration");

  if (input.mode === "video_replicate" && input.engine === "kling") {
    if (duration < 3 || duration > 30) throw new Error("kling_motion_duration_out_of_range");
    return { mode: input.mode, engine: input.engine, provider: "poyo", model: "kling-2.6-motion-control", resolution: "720p", durationSeconds: duration, estimatedCredits: 8 };
  }

  if (input.mode === "video_replicate" && input.engine === "seed") {
    if (duration < 4 || duration > 15) throw new Error("seed_video_duration_out_of_range");
    const billedSeconds = duration * 2;
    return { mode: input.mode, engine: input.engine, provider: "poyo", model: "seedance-2-mini", resolution: "720p", durationSeconds: duration, estimatedCredits: Number((billedSeconds * 12.5).toFixed(2)) };
  }

  if (input.mode === "video_animate" && input.engine === "kling") {
    const rounded = Math.round(duration);
    if (rounded !== 5 && rounded !== 10) throw new Error("kling_animate_duration_must_be_5_or_10");
    return { mode: input.mode, engine: input.engine, provider: "poyo", model: "kling-2.6", resolution: "720p", durationSeconds: rounded, estimatedCredits: rounded * 13 };
  }

  if (duration < 4 || duration > 15 || !Number.isInteger(duration)) throw new Error("seed_animate_duration_out_of_range");
  return { mode: input.mode, engine: input.engine, provider: "poyo", model: "seedance-2-mini", resolution: "720p", durationSeconds: duration, estimatedCredits: Number((duration * 24).toFixed(2)) };
}
