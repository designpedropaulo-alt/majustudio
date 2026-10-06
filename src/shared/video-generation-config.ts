export const MOTION_VIDEO_MODEL = "kling-3.0-motion-control" as const;
export const MOTION_VIDEO_RESOLUTIONS = ["720p", "1080p"] as const;
export const MOTION_CHARACTER_ORIENTATIONS = ["image", "video"] as const;

export type MotionVideoResolution = typeof MOTION_VIDEO_RESOLUTIONS[number];
export type MotionCharacterOrientation = typeof MOTION_CHARACTER_ORIENTATIONS[number];

export type MotionVideoGenerationConfig = {
  model: typeof MOTION_VIDEO_MODEL;
  resolution: MotionVideoResolution;
  characterOrientation: MotionCharacterOrientation;
};

export const DEFAULT_MOTION_VIDEO_CONFIG: MotionVideoGenerationConfig = {
  model: MOTION_VIDEO_MODEL,
  resolution: "720p",
  characterOrientation: "video",
};

export function parseMotionVideoGenerationConfig(value: unknown): MotionVideoGenerationConfig | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.model !== MOTION_VIDEO_MODEL) return null;
  if (!MOTION_VIDEO_RESOLUTIONS.includes(raw.resolution as MotionVideoResolution)) return null;
  if (!MOTION_CHARACTER_ORIENTATIONS.includes(raw.characterOrientation as MotionCharacterOrientation)) return null;
  return {
    model: MOTION_VIDEO_MODEL,
    resolution: raw.resolution as MotionVideoResolution,
    characterOrientation: raw.characterOrientation as MotionCharacterOrientation,
  };
}

export function motionCreditsPerSecond(resolution: MotionVideoResolution) {
  return resolution === "1080p" ? 15 : 9;
}

export function estimatedMotionCredits(durationSeconds: number, resolution: MotionVideoResolution) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  return durationSeconds * motionCreditsPerSecond(resolution);
}
