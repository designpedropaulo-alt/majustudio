import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { canConnectCanvasNodes, defaultCanvasEdgeRoleForNodes } from "../src/shared/canvas";
import { IMAGE_MODELS, estimatedImageCredits } from "../src/shared/image-generation-config";
import { IMAGE_ANIMATION_MODELS, imageAnimationModelLabel, estimatedImageAnimationCredits } from "../src/shared/image-animation-config";
import { DEFAULT_MOTION_VIDEO_CONFIG, estimatedMotionCredits } from "../src/shared/video-generation-config";
import { estimateV42AnimationCredits, estimateV42ImageCredits, estimateV42MotionCredits } from "../src/client/canvas-v42/v42-generation-config";

describe("V42 node/model/credit readiness", () => {
  it("locks the real generation models exposed by the connected nodes", () => {
    expect(IMAGE_MODELS).toEqual(["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"]);
    expect(IMAGE_ANIMATION_MODELS).toEqual([
      "kling-3.0-turbo/standard",
      "kling-3.0-turbo/pro",
      "seedance-2.5-preview",
      "seedance-2.5",
      "seedance-2",
      "seedance-2-fast",
      "seedance-2-mini",
    ]);
    expect(imageAnimationModelLabel("kling-3.0-turbo/standard")).toBe("Kling 3.0 Turbo · Standard (720p)");
    expect(imageAnimationModelLabel("kling-3.0-turbo/pro")).toBe("Kling 3.0 Turbo · Pro (1080p)");
    expect(DEFAULT_MOTION_VIDEO_CONFIG.model).toBe("kling-3.0-motion-control");
  });

  it("keeps frontend estimates on the same pricing functions used by providers", () => {
    const image = { model: "gpt-image-2.5-flare", quality: "medium", resolution: "2K", aspectRatio: "4:5", count: 2 } as const;
    expect(estimateV42ImageCredits(image)).toBe(estimatedImageCredits(image) * 2);

    const animation = { model: "kling-3.0-turbo/standard", resolution: "720p", durationSeconds: 5, movement: "natural", aspectRatio: "auto", count: 2 } as const;
    expect(estimateV42AnimationCredits(animation)).toBe(estimatedImageAnimationCredits(animation) * 2);

    const motion = { resolution: "1080p", characterOrientation: "video", count: 2 } as const;
    expect(estimateV42MotionCredits(motion, 5)).toBe(estimatedMotionCredits(5, "1080p") * 2);
  });

  it("connects DNA, uploads and generated results to every supported generation flow", () => {
    expect(canConnectCanvasNodes("dna", "image")).toBe(true);
    expect(canConnectCanvasNodes("dna", "video_animate")).toBe(true);
    expect(canConnectCanvasNodes("dna", "video_replicate")).toBe(true);

    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "image" }, { kind: "image" })).toBe("reference");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "image" }, { kind: "video_animate" })).toBe("anchor");
    expect(defaultCanvasEdgeRoleForNodes({ kind: "upload", assetMediaKind: "video" }, { kind: "video_replicate" })).toBe("source");

    expect(canConnectCanvasNodes("result_image", "image")).toBe(true);
    expect(canConnectCanvasNodes("result_image", "video_animate")).toBe(true);
    expect(canConnectCanvasNodes("result_video", "video_replicate")).toBe(true);
  });

  it("shows estimate + quantity + connected reference count before node generation", () => {
    // Keep this contract on the dynamic singular/plural label rendered by the connected runtime.
    const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
    expect(runtime).toContain("estimateV42ImageCredits");
    expect(runtime).toContain("estimateV42AnimationCredits");
    expect(runtime).toContain("estimateV42MotionCredits");
    expect(runtime).toContain("connectedReferenceCount");
    expect(runtime).toContain('ref${references === 1 ? "" : "s"} incluída');
    expect(runtime).toContain("As referências/DNA fazem parte do pedido");
    expect(runtime).toContain("provider registra o custo real");
  });

  it("uses persisted upload video duration for Motion preflight and pricing", () => {
    const upload = fs.readFileSync("src/client/canvas-v42/canvas-v42-upload.ts", "utf8");
    const motion = fs.readFileSync("src/server/motion-transfer-routes.ts", "utf8");
    expect(upload).toContain('form.set("durationSeconds"');
    expect(motion).toContain("SELECT r2_key,mime_type,size_bytes,duration_seconds FROM library_assets WHERE id=?1");
    expect(motion).toContain("estimatedMotionCredits");
  });

  it("fails closed on MAJU DNA and sends only real provider-backed generation kinds", () => {
    const preflight = fs.readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    const execution = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    expect(preflight).toContain('role: "identity"');
    expect(preflight).toContain("dna_identity_board_missing");
    expect(execution).toContain("maju_identity_board_required");
    expect(execution).toContain("maju_identity_reference_required");
  });
});
