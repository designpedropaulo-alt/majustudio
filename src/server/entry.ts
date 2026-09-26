import { Hono } from "hono";
import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { requireStudioAccess, type AccessBindings } from "./access-auth";

type RootBindings = AccessBindings & {
  DB: D1Database;
  MEDIA: R2Bucket;
};

const root = new Hono<{ Bindings: RootBindings }>();

root.use("/api/*", async (c, next) => {
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  await next();
});

root.route("/", app);
root.route("/api", canvasMediaRoutes);

export default root;
