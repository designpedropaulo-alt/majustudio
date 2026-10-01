import { Hono } from "hono";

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
    },
    video: {
      enabled: videoEnabled,
      ready: videoEnabled && hasCredential,
      motionControl: videoEnabled && hasCredential,
      imageToVideo: videoEnabled && hasCredential,
    },
  };
}

generationReadinessRoutes.get("/generation-readiness", (c) => {
  return c.json(generationReadiness(c.env), 200, { "Cache-Control": "no-store" });
});
