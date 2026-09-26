import { Hono } from "hono";
import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { poyoImageRoutes } from "./poyo-image-routes";
import { generationRoutes } from "./generation-routes";
import { agentControlRoutes } from "./agent-control-routes";
import { requireStudioAccess, type AccessBindings } from "./access-auth";

type RootBindings = AccessBindings & {
  DB: D1Database;
  MEDIA: R2Bucket;
  MAJUSTUDIO_AGENT_TOKEN?: string;
  POYO_API_KEY?: string;
  MAJUSTUDIO_PROVIDER_MEDIA_SECRET?: string;
};

const root = new Hono<{ Bindings: RootBindings }>();

root.use("/api/*", async (c, next) => {
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  await next();
});

root.route("/", app);
root.route("/api", canvasMediaRoutes);
root.route("/api", poyoImageRoutes);
root.route("/api", generationRoutes);
root.route("/api", agentControlRoutes);

export default root;
