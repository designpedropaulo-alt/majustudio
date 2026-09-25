import { Hono } from "hono";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: "majustudio"
  })
);

app.get("/api/health/infra", async (c) => {
  const row = await c.env.DB
    .prepare("SELECT 1 AS ok")
    .first<{ ok: number }>();

  await c.env.MEDIA.head("__majustudio_healthcheck__");

  return c.json({
    ok: row?.ok === 1,
    service: "majustudio",
    d1: row?.ok === 1,
    r2: true
  });
});

export default app;
