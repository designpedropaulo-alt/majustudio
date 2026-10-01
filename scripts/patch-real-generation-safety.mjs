import fs from "node:fs";

function patch(path, replacements) {
  let text = fs.readFileSync(path, "utf8");
  for (const [from, to] of replacements) {
    if (!text.includes(from)) throw new Error(`missing anchor in ${path}: ${from}`);
    text = text.replace(from, to);
  }
  fs.writeFileSync(path, text);
}

patch("src/server/motion-transfer-routes.ts", [
  [
    'type Bindings = { DB: D1Database; MEDIA: R2Bucket; POYO_API_KEY?: string; POYO_BASE_URL?: string };',
    'type Bindings = { DB: D1Database; MEDIA: R2Bucket; POYO_API_KEY?: string; POYO_BASE_URL?: string; ENABLE_PAID_VIDEO_PROVIDER?: string };\nconst paidVideoReady = (env: Bindings) => env.ENABLE_PAID_VIDEO_PROVIDER === "true" && Boolean(env.POYO_API_KEY?.trim());'
  ],
  [
    'motionTransferRoutes.post("/video-generation-jobs", async (c) => {\n  const body: { preflightId?: unknown; idempotencyKey?: unknown } = await c.req.json().catch(() => ({}));',
    'motionTransferRoutes.post("/video-generation-jobs", async (c) => {\n  if (!paidVideoReady(c.env)) return c.json({ error: "paid_video_provider_disabled" }, 503);\n  const body: { preflightId?: unknown; idempotencyKey?: unknown } = await c.req.json().catch(() => ({}));'
  ],
]);

patch("src/server/image-animation-routes.ts", [
  [
    'type Bindings = { DB: D1Database; MEDIA: R2Bucket; POYO_API_KEY?: string; POYO_BASE_URL?: string };',
    'type Bindings = { DB: D1Database; MEDIA: R2Bucket; POYO_API_KEY?: string; POYO_BASE_URL?: string; ENABLE_PAID_VIDEO_PROVIDER?: string };\nconst paidVideoReady = (env: Bindings) => env.ENABLE_PAID_VIDEO_PROVIDER === "true" && Boolean(env.POYO_API_KEY?.trim());'
  ],
  [
    'imageAnimationRoutes.post("/image-animation-jobs", async (c) => {\n  const body: { preflightId?: unknown; idempotencyKey?: unknown; config?: unknown } = await c.req.json().catch(() => ({}));',
    'imageAnimationRoutes.post("/image-animation-jobs", async (c) => {\n  if (!paidVideoReady(c.env)) return c.json({ error: "paid_video_provider_disabled" }, 503);\n  const body: { preflightId?: unknown; idempotencyKey?: unknown; config?: unknown } = await c.req.json().catch(() => ({}));'
  ],
]);

patch("src/server/entry.ts", [
  [
    'import { providerAccountRoutes } from "./provider-account-routes";',
    'import { providerAccountRoutes } from "./provider-account-routes";\nimport { generationReadinessRoutes } from "./generation-readiness-routes";'
  ],
  [
    'root.route("/api", providerAccountRoutes);',
    'root.route("/api", providerAccountRoutes);\nroot.route("/api", generationReadinessRoutes);'
  ],
]);

patch("wrangler.toml", [
  [
    'POLICY_AUD = "943eb9c0520220bb0c70341a307312dd1f9ae5648f711ea8d84b767d6f52ae12"',
    'POLICY_AUD = "943eb9c0520220bb0c70341a307312dd1f9ae5648f711ea8d84b767d6f52ae12"\nENABLE_PAID_IMAGE_PROVIDER = "false"\nENABLE_PAID_VIDEO_PROVIDER = "false"'
  ],
]);
