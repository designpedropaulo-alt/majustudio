import { Hono } from "hono";
import { providerMediaRoutes } from "./provider-media-routes";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get("/health", (c) => c.json({ ok: true, service: "majustudio-media" }));
app.route("/", providerMediaRoutes);

export default app;
