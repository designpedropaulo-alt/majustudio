import fs from "node:fs";
import { describe, expect, it } from "vitest";

describe("workspace generation architecture", () => {
  const routes = fs.readFileSync("src/server/workspace-generation-routes.ts", "utf8");
  const provider = fs.readFileSync("src/server/workspace-image-provider.ts", "utf8");
  const videoProvider = fs.readFileSync("src/server/workspace-video-provider.ts", "utf8");
  const canvasPage = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
  const canvasCss = fs.readFileSync("src/client/canvas.css", "utf8");
  const providerMedia = fs.readFileSync("src/server/provider-media-routes.ts", "utf8");
  const entry = fs.readFileSync("src/server/entry.ts", "utf8");
  const providerMediaMigration = fs.readFileSync("migrations/0036_provider_media_tokens.sql", "utf8");
  const providerMediaEntry = fs.readFileSync("src/server/provider-media-entry.ts", "utf8");
  const providerMediaWrangler = fs.readFileSync("wrangler.provider-media.toml", "utf8");
  const ci = fs.readFileSync(".github/workflows/ci.yml", "utf8");

  it("uses provider task ids and request-driven polling instead of long waitUntil work", () => {
    expect(routes).toContain("provider_task_id");
    expect(routes).toContain("pollWorkspaceImage");
    expect(routes).not.toContain("waitUntil(");
    expect(provider).toContain("submitWorkspaceImage");
    expect(provider).toContain("pollWorkspaceImage");
    expect(videoProvider).toContain("submitWorkspaceVideo");
    expect(videoProvider).toContain("pollWorkspaceVideo");
    expect(routes).toContain("video_animate");
    expect(routes).toContain("video_replicate");
  });

  it("keeps Motion Control opt-in by requiring an explicit video edge", () => {
    expect(canvasPage).toContain("generationHasVideoSource(node.id)");
    expect(canvasPage).toContain("composerVideoSource");
    expect(canvasPage).not.toContain('media.find((node) => node.mediaKind === "video"),');
    expect(routes).toContain("expandReferenceNodes(snapshot, sourceNodeId)");
    expect(routes).toContain('hasSourceVideo = context.inputs.some((item) => item.mediaKind === "video")');
  });

  it("checks cancellation before polling image and video providers", () => {
    const videoStart = routes.indexOf("async function refreshVideoJob");
    const videoEnd = routes.indexOf("async function refreshJob", videoStart);
    const videoBlock = routes.slice(videoStart, videoEnd);
    expect(videoBlock.indexOf("cancel_requested")).toBeGreaterThan(-1);
    expect(videoBlock.indexOf("cancel_requested")).toBeLessThan(videoBlock.indexOf("pollWorkspaceVideo"));

    const imageStart = routes.indexOf("async function refreshJob");
    const imageEnd = routes.indexOf("async function startVideoGeneration", imageStart);
    const imageBlock = routes.slice(imageStart, imageEnd);
    expect(imageBlock.indexOf("cancel_requested")).toBeGreaterThan(-1);
    expect(imageBlock.indexOf("cancel_requested")).toBeLessThan(imageBlock.indexOf("pollWorkspaceImage"));
  });

  it("keeps retry status and returned jobs scoped to the current preflight attempt", () => {
    expect(routes).toContain("AND preflight_id=?3 ORDER BY created_at ASC");
    expect(routes).toContain("updateAggregateStatus(db: D1Database, projectId: string, sourceNodeId: string, preflightId: string)");
    expect(routes).toContain("updateAggregateStatus(env.DB,row.project_id,row.source_node_id,row.preflight_id)");
    expect(routes).toContain("updateAggregateStatus(env.DB,projectId,sourceNode.id,preflightId)");
    expect(routes).toContain("updateAggregateStatus(c.env.DB,projectId,sourceNode.id,preflightId)");
    expect(routes).toContain(".bind(projectId,sourceNode.id,preflightId).all<JobRow>()");
  });

  it("creates a fresh idempotency key for every generation attempt", () => {
    expect(routes.match(/workspace:\$\{sourceNode\.id\}:\$\{preflightId\}:\$\{index\}/g)?.length).toBe(2);
    expect(routes).not.toContain("`workspace:${sourceNode.id}:${index}`");
  });

  it("exposes cancel and retry controls in the clean Canvas", () => {
    expect(canvasPage).toContain("/generation-jobs/");
    expect(canvasPage).toContain("/cancel");
    expect(canvasPage).toContain("Tentar novamente");
    expect(canvasPage).toContain("retryGeneration");
    expect(canvasPage).toContain('patch: { status: "queued", jobIds: [], errorCode: null }');
    expect(canvasPage).not.toContain('inheritedFromNodeId: node.id');
  });

  it("surfaces provider response details for video submit and status failures", () => {
    expect(videoProvider).toContain("poyo_video_submit_\${response.status}:\${detail}");
    expect(videoProvider).toContain("poyo_video_status_\${response.status}:\${detail}");
    expect(videoProvider).toContain("slice(0, 220)");
  });

  it("extracts nested PoYo error.message and renders generation errors without ellipsis", () => {
    expect(videoProvider).toContain('typeof payload.error === "object"');
    expect(videoProvider).toContain("payload.error.message");
    expect(videoProvider).toContain("nestedDataError");
    expect(canvasPage).toContain('className="canvasGenerationErrorDetail"');
    expect(canvasCss).toContain(".canvasGenerationErrorDetail");
    expect(canvasCss).toContain("overflow-wrap: anywhere");
    expect(canvasCss).toContain("white-space: normal");
  });

  it("validates Motion media before submit and records safe 400 diagnostics", () => {
    expect(videoProvider).toContain("poyo_motion_image_dimensions_out_of_range");
    expect(videoProvider).toContain("poyo_motion_image_aspect_ratio_out_of_range");
    expect(videoProvider).toContain("mp4CodecHint(video.bytes)");
    expect(videoProvider).toContain("sanitizedProviderPayload(payload)");
    expect(videoProvider).toContain("no-provider-detail");
    expect(routes).toContain('100 * 1024 * 1024');
  });

  it("matches the documented Kling 3.0 Motion Control submit contract", () => {
    expect(videoProvider).toContain("callback_url:");
    expect(videoProvider).toContain("/provider-callback/poyo");
    expect(videoProvider).toContain("poyo_motion_video_too_short");
    expect(videoProvider).toContain('config.characterOrientation === "image" ? 10 : 30');
    expect(providerMedia).toContain('post("/provider-callback/poyo"');
    expect(providerMedia).toContain("status: 204");
  });

  it("surfaces PoYo JSON validation details and supports provider HEAD checks", () => {
    expect(videoProvider).toContain("poyo_video_submit_code_");
    expect(videoProvider).toContain("payload.error_message");
    expect(providerMedia).toContain('on("HEAD", "/provider-media/:token/:filename", providerMediaHead)');
    expect(providerMedia).toContain('"cache-control": "public, max-age=60"');
  });

  it("uses a separate public Worker for provider media so Cloudflare Access cannot return HTML", () => {
    expect(routes).toContain("PROVIDER_MEDIA_ORIGIN");
    expect(routes).toContain("env.PROVIDER_MEDIA_ORIGIN");
    expect(providerMediaEntry).toContain('providerMediaRoutes');
    expect(providerMediaEntry).toContain('get("/health"');
    expect(providerMediaWrangler).toContain('name = "majustudio-media"');
    expect(providerMediaWrangler).not.toContain("[assets]");
    expect(ci).toContain("Deploy public provider media gateway");
    expect(ci).toContain("Public provider media route is still returning HTML");
  });

  it("routes provider media through the Worker before SPA asset fallback", () => {
    const wrangler = fs.readFileSync("wrangler.toml", "utf8");
    expect(wrangler).toContain('"/provider-media/*"');
    expect(wrangler).toContain('"/provider-callback/*"');
    expect(wrangler).toContain('not_found_handling = "single-page-application"');
  });

  it("gives provider media URLs a real file extension and keeps legacy token routes compatible", () => {
    expect(routes).toContain("/provider-media/${token}/source.${extension}");
    expect(providerMedia).toContain('get("/provider-media/:token/:filename", providerMediaGet)');
    expect(videoProvider).toContain("MOTION_IMAGE_MIME");
    expect(videoProvider).toContain("MOTION_VIDEO_MIME");
    expect(videoProvider).toContain("poyo_motion_image_must_be_jpeg_or_png");
    expect(videoProvider).toContain("poyo_motion_video_must_be_mp4_or_mov");
  });

  it("uses expiring public R2 URLs for provider video inputs instead of base64 uploads", () => {
    expect(videoProvider).toContain("input.publicUrl");
    expect(videoProvider).not.toContain("/api/common/upload/base64");
    expect(routes).toContain("createProviderMediaUrl");
    expect(routes).toContain("provider_media_tokens");
    expect(providerMedia).toContain('get("/provider-media/:token", providerMediaGet)');
    expect(providerMedia).toContain("expires_at");
    expect(providerMedia).toContain("accept-ranges");
    expect(entry).toContain("providerMediaRoutes");
    expect(providerMediaMigration).toContain("CREATE TABLE IF NOT EXISTS provider_media_tokens");
  });

  it("selects PoYo edit variants automatically when image references are connected", () => {
    expect(provider).toContain('"nano-banana-pro-edit"');
    expect(provider).toContain('"flux-2-pro-edit"');
    expect(provider).toContain("providerImageModel");
    expect(provider).toContain("maxReferences");
    expect(provider).toContain("providerModel: model");
    expect(canvasPage).toContain("Nano Banana Pro");
    expect(canvasPage).toContain("FLUX.2 Pro");
    expect(routes).toContain("submitted.providerModel");
  });

  it("writes generated output to results, Library and workspace result nodes", () => {
    expect(routes).toContain("generation_results");
    expect(routes).toContain("library_assets");
    expect(routes).toContain("generation_provenance");
    expect(routes).toContain("appendResultNode");
  });
});
