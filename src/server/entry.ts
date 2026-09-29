import { Hono } from "hono";
import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { canvasRoutes } from "./canvas-routes";
import { generationPreflightRoutes } from "./generation-preflight-routes";
import { generationExecutionRoutes } from "./generation-execution-routes";
import { videoGenerationRoutes } from "./video-generation-routes";
import { providerAccountRoutes } from "./provider-account-routes";
import { requireStudioAccess, type AccessBindings } from "./access-auth";

type RootBindings = AccessBindings & {
  DB: D1Database;
  MEDIA: R2Bucket;
  POYO_API_KEY?: string;
  POYO_BASE_URL?: string;
  ENABLE_PAID_IMAGE_PROVIDER?: string;
};

const root = new Hono<{ Bindings: RootBindings }>();

root.use("/api/*", async (c, next) => {
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  await next();
});

root.route("/", app);
root.route("/api", canvasMediaRoutes);
root.route("/api", canvasRoutes);
root.route("/api", generationPreflightRoutes);
root.route("/api", generationExecutionRoutes);
root.route("/api", videoGenerationRoutes);
root.route("/api", providerAccountRoutes);

export default root;
