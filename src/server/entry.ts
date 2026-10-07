import { Hono } from "hono";
import app from "./index";
import { generationHistoryRoutes } from "./generation-history-routes";
import { providerAccountRoutes } from "./provider-account-routes";
import { generationReadinessRoutes } from "./generation-readiness-routes";
import { libraryUploadRoutes } from "./library-upload-routes";
import { libraryOrganizationRoutes } from "./library-organization-routes";
import { libraryContentRoutes } from "./library-content-routes";
import { projectDuplicateRoutes } from "./project-duplicate-routes";
import { resultsRoutes } from "./results-routes";
import { referenceRoutes } from "./reference-routes";
import { dnaHistoryRoutes } from "./dna-history-routes";
import { operationsRoutes } from "./operations-routes";
import { workspaceRoutes } from "./workspace-routes";
import { workspaceGenerationRoutes } from "./workspace-generation-routes";
import { tiktokDownloadRoutes } from "./tiktok-download-routes";
import { providerMediaRoutes } from "./provider-media-routes";
import { requireStudioAccess, type AccessBindings } from "./access-auth";

type RootBindings = AccessBindings & {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  POYO_API_KEY?: string;
  POYO_BASE_URL?: string;
  ENABLE_PAID_IMAGE_PROVIDER?: string;
  ENABLE_PAID_VIDEO_PROVIDER?: string;
  PROVIDER_MEDIA_ORIGIN?: string;
};

const root = new Hono<{ Bindings: RootBindings }>();

root.route("/", providerMediaRoutes);

root.use("/api/*", async (c, next) => {
  const denial = await requireStudioAccess(c.req.raw, c.env);
  if (denial) return denial;
  await next();
});

root.route("/api", libraryUploadRoutes);
root.route("/api", libraryOrganizationRoutes);
root.route("/api", libraryContentRoutes);
root.route("/api", projectDuplicateRoutes);
root.route("/api", resultsRoutes);
root.route("/api", referenceRoutes);
root.route("/api", dnaHistoryRoutes);
root.route("/api", operationsRoutes);
root.route("/api", workspaceRoutes);
root.route("/api", workspaceGenerationRoutes);
root.route("/api", tiktokDownloadRoutes);
root.route("/", app);
root.route("/api", generationHistoryRoutes);
root.route("/api", providerAccountRoutes);
root.route("/api", generationReadinessRoutes);

export default root;
