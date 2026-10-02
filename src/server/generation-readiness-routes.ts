import { Hono } from "hono";
import { DEFAULT_IMAGE_GENERATION_CONFIG, IMAGE_MODELS } from "../shared/image-generation-config";
import { DEFAULT_IMAGE_ANIMATION_CONFIG, IMAGE_ANIMATION_MODELS } from "../shared/image-animation-config";
import { MOTION_VIDEO_MODEL } from "../shared/video-generation-config";

type Bindings = {
  POYO_API_KEY?: string;
  ENABLE_PAID_IMAGE_PROVIDER?: string;
  ENABLE_PAID_VIDEO_PROVIDER?: string;
};

export const generationReadinessRoutes = new Hono<{ Bindings: Bindings }>();

export function generationReadiness(env: Bindings) {
  const hasCredential = Boolean(env.POYO_API_KEY?.trim());
  const imageEnabled = env.ENABLE_PAID_IMAGE_PROVIDER === "true";
  const videoEnabled = env.ENABLE_PAID_VIDEO_PROVIDER === "true";
  return {
    provider: "poyo",
    credentialConfigured: hasCredential,
    image: {
      enabled: imageEnabled,
      ready: imageEnabled && hasCredential,
      fallback: imageEnabled && hasCredential ? null : "mock-image-v1",
      models: [...IMAGE_MODELS],
      defaultModel: DEFAULT_IMAGE_GENERATION_CONFIG.model,
    },
    video: {
      enabled: videoEnabled,
      ready: videoEnabled && hasCredential,
      motionControl: videoEnabled && hasCredential,
      motionControlModel: MOTION_VIDEO_MODEL,
      imageToVideo: videoEnabled && hasCredential,
      imageToVideoModels: [...IMAGE_ANIMATION_MODELS],
      defaultImageToVideoModel: DEFAULT_IMAGE_ANIMATION_CONFIG.model,
    },
  };
}

generationReadinessRoutes.get("/generation-readiness", (c) => {
  return c.json(generationReadiness(c.env), 200, { "Cache-Control": "no-store" });
});
