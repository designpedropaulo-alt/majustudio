import fs from "node:fs";
import { describe, expect, it } from "vitest";

const workspace = fs.readFileSync("src/shared/workspace.ts", "utf8");
const generationRoutes = fs.readFileSync("src/server/workspace-generation-routes.ts", "utf8");
import { EMPTY_WORKSPACE_SNAPSHOT, normalizeWorkspaceSnapshot } from "../src/shared/workspace";

describe("Canvas node system v2", () => {
  const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
  const css = fs.readFileSync("src/client/canvas.css", "utf8");

  it("accepts upload, text, multi-reference and draft generation nodes", () => {
    const snapshot = normalizeWorkspaceSnapshot({
      ...EMPTY_WORKSPACE_SNAPSHOT,
      nodes: [
        { id: "upload", type: "upload", x: 10, y: 10, assetId: null, name: "Upload", mediaKind: null, durationSeconds: null },
        { id: "text", type: "text", x: 240, y: 10, text: "contexto" },
        { id: "refs", type: "references", x: 470, y: 10, name: "Várias Referências", memberNodeIds: ["upload"] },
        { id: "gen", type: "generation", x: 700, y: 10, prompt: "", generationKind: "image", status: "draft", jobIds: [], errorCode: null },
      ],
      edges: [
        { id: "edge-1", source: "text", target: "gen", role: "reference" },
      ],
    });
    expect(snapshot?.nodes.map((node) => node.type)).toEqual(["upload", "text", "references", "generation"]);
    expect(snapshot?.nodes[3]).toMatchObject({ status: "draft", generationKind: "image" });
  });

  it("exposes semantic palette, drag-drop and manual connections", () => {
    expect(page).toContain("Várias Referências");
    expect(page).toContain("addUploadNode");
    expect(page).toContain("addTextNode");
    expect(page).toContain("createDraftGenerationNode");
    expect(page).toContain("handleCanvasDrop");
    expect(page).toContain("onDragStart");
    expect(page).toContain("canvasPortOut");
    expect(page).toContain("canvasPortIn");
  });

  it("keeps Studio chrome inside Canvas", () => {
    expect(page).toContain("/api/provider-account");
    expect(page).toContain("canvasCredits");
    expect(page).toContain("canvasThemeToggle");
  });

  it("supports expandable media and animated node UX", () => {
    expect(page).toContain("expandedNodeId");
    expect(page).toContain("Ampliar mídia");
    expect(css).toContain(".canvasNode.expanded");
    expect(css).toContain("@keyframes canvasNodeEnter");
    expect(css).toContain("@keyframes canvasPopoverIn");
  });


  it("keeps node controls inline, references simple and edges anchored to real ports", () => {
    expect(page).toContain("canvasNodeApprovedControls");
    expect(page).not.toContain("canvasGenerationQuickSettings");
    expect(page).toContain("canvasReferenceAttachCard");
    expect(page).not.toContain("Atualizar do Canvas");
    expect(page).not.toContain("Carregando recursos reais");
    expect(page).toContain('querySelector<HTMLElement>(".canvasPortIn")');
    expect(page).toContain('querySelector<HTMLElement>(".canvasPortOut")');
    expect(page).toContain("nodeConnectionPoint(source, \"out\", nodeGeometries[source.id])");
    expect(page).toContain("nodeConnectionPoint(target, \"in\", nodeGeometries[target.id])");
    expect(css).toContain("overflow: visible !important");
    expect(css).toContain("right: -18px !important");
  });

  it("uses the approved custom model dropdown inside generation nodes", () => {
    expect(page).toContain("canvasNodeModelSelect");
    expect(page).toContain("canvasNodeModelSelectButton");
    expect(page).toContain("canvasNodeModelMenu");
    expect(page).toContain('path d="M2.25 4.25 6 8l3.75-3.75"');
    expect(page).not.toContain('<select\n                                    value={state.settings.video.model}');
    expect(css).toContain(".canvasNodeModelSelectButton");
    expect(css).toContain(".canvasNodeModelMenu");
  });

  it("matches the approved always-visible generation layout", () => {
    expect(page).toContain("canvasNodeApprovedControls");
    expect(page).not.toContain("nodeSettingsOpenId");
    expect(page).not.toContain("canvasGenerationQuickSettings");
    expect(css).toContain("approved generation node — exact layout");
    expect(css).toContain("width: 258px !important");
    expect(css).toContain("grid-template-columns: 65px minmax(0,1fr) !important");
  });

  it("closes the generation model dropdown with Escape", () => {
    expect(page).toContain('if (event.key === "Escape")');
    expect(page).toContain("setNodeModelMenuOpenId(null)");
  });

  it("keeps all dark-theme nodes on the same black surface", () => {
    expect(css).toContain('html:not([data-theme="light"]) .canvasNode');
    expect(css).toContain('background: #0b0b0c !important');
    expect(css).toContain('.canvasNodeGeneration');
    expect(css).toContain('.canvasNodeResult');
  });

  it("shows simplified image quality, feed/story format, quantity and real credit estimate", () => {
    expect(page).toContain("canvasNodeCost");
    expect(page).toContain("Custo estimado");
    expect(page).toContain("créditos cada");
    expect(page).toContain("canvasNodeInlineQuantity");
    expect(page).toContain("Story · 9:16");
    expect(page).toContain("Feed · 4:5");
    expect(page).toContain("IMAGE_RESOLUTIONS.map");
    expect(css).toContain(".canvasNodeInlineQuantity");
    expect(css).toContain("stroke-dasharray: none");
  });

  it("keeps generation model dropdown on the neutral black palette", () => {
    expect(css).toContain("neutral-black approved model dropdown");
    expect(css).toContain("background: #0b0b0c !important");
    expect(css).toContain("background: #1a1a1d !important");
  });

  it("supports the Frame node with automatic extraction and reusable output", () => {
    expect(page).toContain("addFrameNode");
    expect(page).toContain("extractBestFrame");
    expect(page).toContain("processFrameVideo");
    expect(page).toContain("sourceAssetId: null");
    expect(page).not.toContain('uploadLibraryAsset(file, "video", baseName, extracted.durationSeconds)');
    expect(page).toContain("Frame");
    expect(page).toContain("melhor frame");
    expect(page).toContain('accept="video/*"');
    expect(css).toContain(".canvasNodeFrame");
    expect(css).toContain(".canvasFrameDropzone");
    expect(workspace).toContain('type: "frame"');
    expect(generationRoutes).toContain('node.type === "frame"');
  });

  it("recovers Frame extraction from flaky seek/decode failures", () => {
    expect(page).toContain("waitForDecodedVideoFrame");
    expect(page).toContain("requestVideoFrameCallback");
    expect(page).toContain("video.seekable");
    expect(page).toContain("decodedSamples");
    expect(page).toContain("frame_no_decodable_frame");
    expect(page).toContain("One broken seek should not abort");
  });

  it("extracts frames from browser-reencoded videos with late dimensions", () => {
    expect(page).toContain("ensureVideoDimensions");
    expect(page).toContain("frame_invalid_dimensions");
    expect(page).toContain("MediaRecorder/WebM/fragmented MP4");
    expect(page).toContain("video.videoWidth > 0");
    expect(page).toContain("Number.isFinite(video.duration)");
  });

  it("falls back to FFmpeg WASM for local HEVC/H.265 Frame extraction", () => {
    expect(page).toContain("extractBestFrameWithFfmpeg");
    expect(page).toContain("@ffmpeg/ffmpeg@0.12.15");
    expect(page).toContain("@ffmpeg/core@0.12.10");
    expect(page).toContain("frame_ffmpeg_decode_failed");
    expect(page).toContain("frame_invalid_dimensions");
    expect(page).toContain("shouldFallback");
  });

  it("boots the FFmpeg class worker through same-origin blob URLs", () => {
    expect(page).toContain("ffmpegClassWorkerUrl");
    expect(page).toContain("classWorkerURL");
    expect(page).toContain("worker.js");
    expect(page).toContain("dist/esm/ffmpeg-core.js");
    expect(page).toContain("frame_ffmpeg_bootstrap_failed");
  });

  it("uses a dedicated HEVC/H.265 browser decoder before the legacy FFmpeg fallback", () => {
    expect(page).toContain("extractBestFrameWithWasmpeg");
    expect(page).toContain("@wasmpeg/core@1.0.1");
    expect(page).toContain("dist/cpu.js");
    expect(page).toContain("frame_wasmpeg_bootstrap_failed");
    expect(page).toContain("frame_decoder_fallbacks_failed");
    expect(page).toContain("decoder.nextFrame(sampleWidth, sampleHeight)");
  });

  it("uses a compact media preview for Frame and Upscale results", () => {
    expect(page).toContain("mediaPreview");
    expect(page).toContain("canvasMediaPreviewBackdrop");
    expect(page).toContain("Ver maior");
    expect(page).toContain("Fechar visualização");
    expect(css).toContain(".canvasMediaPreview");
    expect(css).toContain("width: fit-content");
    expect(css).toContain("width: auto");
    expect(css).toContain("height: auto");
    expect(css).toContain("object-fit: contain");
    expect(css).toContain(".canvasUpscaleActionsThree");
  });

  it("supports the Upscale node with local natural 2x/4x processing", () => {
    expect(page).toContain("addUpscaleNode");
    expect(page).toContain("naturalUpscale");
    expect(page).toContain("Fazer upscale");
    expect(page).toContain("0 créditos");
    expect(page).toContain('accept="image/*"');
    expect(page).toContain("imageAssetIdForNode");
    expect(css).toContain(".canvasNodeUpscale");
    expect(css).toContain(".canvasUpscaleScale");
    expect(workspace).toContain('type: "upscale"');
    expect(generationRoutes).toContain('node.type === "upscale"');
  });

  it("supports TikTok download nodes with selectable audio and Frame output", () => {
    const route=fs.readFileSync("src/server/tiktok-download-routes.ts","utf8");
    const entry=fs.readFileSync("src/server/entry.ts","utf8");
    expect(page).toContain("addTikTokNode");
    expect(page).toContain("runTikTokDownload");
    expect(page).toContain("Com áudio");
    expect(page).toContain("Sem áudio");
    expect(page).toContain("stripAudioTrack");
    expect(page).toContain("Sem marca d’água");
    expect(page).toContain('payload.type === "tiktok"');
    expect(page).toContain('target.type !== "frame"');
    expect(css).toContain(".canvasNodeTiktok");
    expect(css).toContain(".canvasTikTokAudio");
    expect(workspace).toContain('type: "tiktok"');
    expect(generationRoutes).toContain('"tiktok"');
    expect(route).toContain("https://www.tikwm.com/api/");
    expect(route).toContain("https://tdownv4.sl-bjs.workers.dev/");
    expect(route).toContain("__UNIVERSAL_DATA_FOR_REHYDRATION__");
    expect(route).toContain("resolveWithTikTokPage");
    expect(route).toContain("resolved.cookie");
    expect(route).toContain("fetchResolvedVideo");
    expect(page).toContain("Resolve and fetch in one backend request");
    expect(page).not.toContain('fetch("/api/tiktok/resolve"');
    expect(page).toContain("Código: ${code}");
    expect(route).toContain('post("/tiktok/video"');
    expect(entry).toContain('root.route("/api", tiktokDownloadRoutes)');
  });

  it("supports @mentions that bind prompt references to real Canvas nodes", () => {
    expect(page).toContain("mentionTrigger");
    expect(page).toContain("mentionNodeLabel");
    expect(page).toContain("renderMentionMenu");
    expect(page).toContain("Referenciar node");
    expect(page).toContain("Use @ para referenciar nodes");
    expect(page).toContain("composerMentionNodeIds");
    expect(page).toContain('role: source.type === "dna" ? "identity" : "reference"');
    expect(css).toContain(".canvasMentionMenu");
    expect(css).toContain(".canvasMentionOption");
  });

  it("supports compact inline generation controls and live drag connections", () => {
    expect(page).toContain("beginConnectionDrag");
    expect(page).toContain("moveConnectionDrag");
    expect(page).toContain("endConnectionDrag");
    expect(page).toContain("canvasEdgePreview");
    expect(page).toContain("canvasNodeInlineModel");
    expect(css).toContain("right: -39px !important");
    expect(css).toContain(".canvasNodeGeneration");
  });

  it("supports smooth Mac trackpad pan and pinch zoom without browser gesture leakage", () => {
    expect(page).toContain("handleCanvasWheel");
    expect(page).toContain('addEventListener("wheel", onWheel, { passive: false })');
    expect(page).toContain('removeEventListener("wheel", onWheel)');
    expect(page).not.toContain("onWheel={handleCanvasWheel}");
    expect(page).toContain("event.preventDefault()");
    expect(page).toContain("event.ctrlKey");
    expect(page).toContain("requestAnimationFrame");
    expect(css).toContain("overscroll-behavior: none");
    expect(page).toContain("wheelPanRef");
  });

  it("throttles drag/pan and keeps loaded content visible", () => {
    expect(page).toContain("requestAnimationFrame");
    expect(page).toContain("activeJobsKey");
    expect(page).toContain("stateRef.current");
    expect(page).toContain("keepWorkspaceVisible");
  });
});
