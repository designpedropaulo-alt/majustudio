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
import { generationReadinessRoutes } from "./generation-readiness-routes";
import { libraryUploadRoutes } from "./library-upload-routes";
import { libraryOrganizationRoutes } from "./library-organization-routes";
import { libraryContentRoutes } from "./library-content-routes";
import { projectDuplicateRoutes } from "./project-duplicate-routes";
import { projectPreviewRoutes } from "./project-preview-routes";
import { resultsRoutes } from "./results-routes";
import { referenceRoutes } from "./reference-routes";
import { dnaHistoryRoutes } from "./dna-history-routes";
import { operationsRoutes } from "./operations-routes";
import { requireStudioAccess, type AccessBindings } from "./access-auth";

type RootBindings = AccessBindings & {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
};

const root = new Hono<{ Bindings: RootBindings }>();

root.get("/canvas-v42-preview.html", async (c) => {
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  const headers = new Headers(asset.headers);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");
  return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
});

root.use("/api/*", async (c, next) => {
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  await next();
});

root.route("/api", libraryUploadRoutes);
root.route("/api", libraryOrganizationRoutes);
root.route("/api", libraryContentRoutes);
root.route("/api", projectDuplicateRoutes);
root.route("/api", projectPreviewRoutes);
root.route("/api", resultsRoutes);
root.route("/api", referenceRoutes);
root.route("/api", dnaHistoryRoutes);
root.route("/api", operationsRoutes);
root.route("/", app);
root.route("/api", canvasMediaRoutes);
root.route("/api", canvasRoutes);
root.route("/api", generationPreflightRoutes);
root.route("/api", generationExecutionRoutes);
root.route("/api", generationHistoryRoutes);
root.route("/api", motionTransferRoutes);
root.route("/api", imageAnimationRoutes);
root.route("/api", providerAccountRoutes);
root.route("/api", generationReadinessRoutes);

export default root;
