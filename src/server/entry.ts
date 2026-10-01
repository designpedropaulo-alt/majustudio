import { Hono } from "hono";
import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { canvasRoutes } from "./canvas-routes";
import { generationPreflightRoutes } from "./generation-preflight-routes";
import { generationExecutionRoutes } from "./generation-execution-routes";
import { generationHistoryRoutes } from "./generation-history-routes";
import { motionTransferRoutes } from "./motion-transfer-routes";
import { imageAnimationRoutes } from "./image-animation-routes";
import { providerAccountRoutes } from "./provider-account-routes";
import { libraryUploadRoutes } from "./library-upload-routes";
import { projectDuplicateRoutes } from "./project-duplicate-routes";
import { projectPreviewRoutes } from "./project-preview-routes";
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

// Keep the dedicated upload route before the legacy app route so large media
// uses the same buffered R2 write strategy already proven by Canvas uploads.
root.route("/api", libraryUploadRoutes);
root.route("/api", projectDuplicateRoutes);
root.route("/api", projectPreviewRoutes);
root.route("/", app);
root.route("/api", canvasMediaRoutes);
root.route("/api", canvasRoutes);
root.route("/api", generationPreflightRoutes);
root.route("/api", generationExecutionRoutes);
root.route("/api", generationHistoryRoutes);
root.route("/api", motionTransferRoutes);
root.route("/api", imageAnimationRoutes);
root.route("/api", providerAccountRoutes);

export default root;
