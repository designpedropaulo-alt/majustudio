import { Hono } from "hono";
import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { poyoImageRoutes } from "./poyo-image-routes";
import { generationRoutes } from "./generation-routes";
import { agentControlRoutes } from "./agent-control-routes";
import { providerMediaDiagnosticRoutes } from "./provider-media-diagnostic-routes";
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
  // Provider media and its read-only diagnostic are invoked only through the
  // dedicated provider-media Worker service binding. The main public hostname
  // remains protected by Cloudflare Access before requests reach this Worker.
  if (
    c.req.path.startsWith("/api/provider-media/") ||
    c.req.path === "/api/provider-media-diagnostic/dna"
  ) {
    await next();
    return;
  }
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  await next();
});

root.route("/", app);
root.route("/api", canvasMediaRoutes);
root.route("/api", poyoImageRoutes);
root.route("/api", generationRoutes);
root.route("/api", agentControlRoutes);
root.route("/api", providerMediaDiagnosticRoutes);

export default root;
