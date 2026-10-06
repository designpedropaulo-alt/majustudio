import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DnaProfile } from "../shared/dna";
import {
  IMAGE_ANIMATION_ASPECT_RATIOS,
  IMAGE_ANIMATION_MODELS,
  estimatedImageAnimationCredits,
  imageAnimationModelLabel,
  maxAnimationDuration,
  supportedAnimationResolutions,
  type ImageAnimationModel,
} from "../shared/image-animation-config";
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_MODELS,
  IMAGE_QUALITIES,
  IMAGE_RESOLUTIONS,
  estimatedImageCredits,
  imageModelSupportsAutoRatio,
  imageModelSupportsQuality,
  imageModelSupportsResolution,
  type ImageModel,
} from "../shared/image-generation-config";
import type { LibraryAsset } from "../shared/library";
import type { Project } from "../shared/projects";
import { MOTION_CHARACTER_ORIENTATIONS, MOTION_VIDEO_RESOLUTIONS, estimatedMotionCredits, motionCreditsPerSecond } from "../shared/video-generation-config";
import type {
  WorkspaceAssetNode,
  WorkspaceEdge,
  WorkspaceGenerationNode,
  WorkspaceFrameNode,
  WorkspaceUpscaleNode,
  WorkspaceTikTokNode,
  WorkspaceReferenceGroupNode,
  WorkspaceTextNode,
  WorkspaceUploadNode,
  WorkspaceNode,
  WorkspaceResultNode,
  WorkspaceSnapshot,
} from "../shared/workspace";
import {
  INITIAL_CANVAS_WORKSPACE_STATE,
  canvasSettingsSummary,
  canvasWorkspaceReducer,
  nextCanvasNodePosition,
} from "./canvas-state";
import "./canvas.css";

type Props = {
  project: Project;
  onBack: () => void;
  theme: "light" | "dark";
  onTheme: () => void;
};

type DragState = { id: string; startX: number; startY: number; nodeX: number; nodeY: number };
type PanState = { startX: number; startY: number; viewportX: number; viewportY: number };
type ModelMenu = "image" | "video" | null;

type JobResponse = {
  job: {
    id: string;
    sourceNodeId: string;
    status: "queued" | "running" | "succeeded" | "failed";
    errorCode: string | null;
  };
  result: {
    id: string;
    jobId: string;
    resultNodeId: string;
    libraryAssetId: string | null;
    mediaKind: "image" | "video";
    durationSeconds: number | null;
  } | null;
};

function mediaKind(asset: LibraryAsset): "image" | "video" {
  return asset.kind === "video" || asset.mimeType.startsWith("video/") ? "video" : "image";
}

type NodeGeometry = {
  width: number;
  height: number;
  in?: { x: number; y: number };
  out?: { x: number; y: number };
};

function nodeConnectionPoint(
  node: WorkspaceNode,
  side: "in" | "out",
  geometry?: NodeGeometry,
) {
  const measured = geometry?.[side];
  if (measured) {
    return { x: node.x + measured.x, y: node.y + measured.y };
  }
  const width = geometry?.width ?? 210;
  const height = geometry?.height ?? 240;
  return {
    x: side === "out" ? node.x + width + 8 : node.x - 2,
    y: node.y + height / 2,
  };
}

function generationLabel(status: WorkspaceGenerationNode["status"]) {
  if (status === "draft") return "Rascunho";
  if (status === "queued") return "Na fila";
  if (status === "running") return "Gerando…";
  if (status === "succeeded") return "Concluído";
  return "Falhou";
}

type MentionMenuState = {
  target: "composer" | string;
  start: number;
  end: number;
  query: string;
};

function mentionNodeLabel(node: WorkspaceNode) {
  if (node.type === "dna") return node.name || "DNA MAJU";
  if (node.type === "text") return "Texto";
  if (node.type === "references") return node.name || "Várias Referências";
  if (node.type === "frame") return node.sourceName || "Frame";
  if (node.type === "upscale") return node.name || "Upscale";
  if (node.type === "tiktok") return node.name || "TikTok";
  if (node.type === "upload") return node.name || "Upload";
  if (node.type === "asset" || node.type === "result") return node.name || (node.mediaKind === "video" ? "Vídeo" : "Imagem");
  if (node.type === "generation") return node.generationKind === "video" ? "Geração de vídeo" : "Geração de imagem";
  return "Node";
}

function mentionNodeKind(node: WorkspaceNode) {
  if (node.type === "dna") return "Identidade";
  if (node.type === "text") return "Texto";
  if (node.type === "references") return "Grupo";
  if (node.type === "frame") return "Frame";
  if (node.type === "upscale") return "Upscale";
  if (node.type === "tiktok") return "TikTok";
  if (node.type === "upload") return node.mediaKind === "video" ? "Vídeo" : node.mediaKind === "image" ? "Imagem" : "Upload";
  if (node.type === "asset" || node.type === "result") return node.mediaKind === "video" ? "Vídeo" : "Imagem";
  return node.type === "generation" ? "Geração" : "Node";
}

function isMentionableNode(node: WorkspaceNode) {
  if (node.type === "dna" || node.type === "text" || node.type === "references") return true;
  if (node.type === "asset" || node.type === "result") return true;
  if (node.type === "upload") return Boolean(node.assetId && node.mediaKind);
  if (node.type === "frame") return Boolean(node.frameAssetId);
  if (node.type === "upscale") return Boolean(node.outputAssetId);
  if (node.type === "tiktok") return Boolean(node.assetId);
  return false;
}

function mentionTrigger(value: string, cursor: number) {
  const before = value.slice(0, cursor);
  const match = before.match(/(?:^|\s)@([^\s@]*)$/);
  if (!match) return null;
  const query = match[1] ?? "";
  return {
    start: cursor - query.length - 1,
    end: cursor,
    query,
  };
}

function snapScreenPixel(value: number) {
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  return Math.round(value * ratio) / ratio;
}

function snapWorldPixel(value: number, zoom: number) {
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  const safeZoom = zoom || 1;
  return Math.round(value * safeZoom * ratio) / (safeZoom * ratio);
}

function keepWorkspaceVisible(snapshot: WorkspaceSnapshot) {
  if (!snapshot.nodes.length) return snapshot;
  const zoom = snapshot.viewport.zoom || 1;
  const minX = Math.min(...snapshot.nodes.map((node) => node.x));
  const minY = Math.min(...snapshot.nodes.map((node) => node.y));
  const maxX = Math.max(...snapshot.nodes.map((node) => node.x + 210));
  const maxY = Math.max(...snapshot.nodes.map((node) => node.y + 270));
  const availableWidth = Math.max(320, window.innerWidth);
  const availableHeight = Math.max(320, window.innerHeight - 170);
  let x = snapshot.viewport.x;
  let y = snapshot.viewport.y;

  const screenMinX = minX * zoom + x;
  const screenMaxX = maxX * zoom + x;
  const screenMinY = minY * zoom + y;
  const screenMaxY = maxY * zoom + y;

  if (screenMinX < 24) x += 24 - screenMinX;
  if (screenMinY < 18) y += 18 - screenMinY;
  if ((maxX - minX) * zoom < availableWidth - 48 && screenMaxX > availableWidth - 24) {
    x -= screenMaxX - (availableWidth - 24);
  }
  if ((maxY - minY) * zoom < availableHeight - 36 && screenMaxY > availableHeight - 18) {
    y -= screenMaxY - (availableHeight - 18);
  }

  if (x === snapshot.viewport.x && y === snapshot.viewport.y) return snapshot;
  return { ...snapshot, viewport: { ...snapshot.viewport, x: snapScreenPixel(x), y: snapScreenPixel(y) } };
}

function imageModelLabel(model: ImageModel) {
  if (model === "gpt-image-2.5-sunburst") return "GPT Image 2.5 · Sunburst";
  if (model === "nano-banana-pro") return "Nano Banana Pro";
  if (model === "flux-2-pro") return "FLUX.2 Pro";
  return "GPT Image 2.5 · Flare";
}

function ratioGlyph(value: string) {
  if (value === "auto") return { width: 22, height: 22 };
  const [rawW, rawH] = value.split(":").map(Number);
  const w = rawW || 1;
  const h = rawH || 1;
  const scale = 24 / Math.max(w, h);
  return {
    width: Math.max(8, Math.round(w * scale)),
    height: Math.max(8, Math.round(h * scale)),
  };
}

function isReusableMediaNode(node: WorkspaceNode): node is WorkspaceAssetNode | WorkspaceResultNode | WorkspaceUploadNode | WorkspaceFrameNode | WorkspaceUpscaleNode | WorkspaceTikTokNode {
  return node.type === "asset"
    || node.type === "result"
    || (node.type === "upload" && Boolean(node.assetId && node.mediaKind))
    || (node.type === "frame" && Boolean(node.frameAssetId))
    || (node.type === "upscale" && Boolean(node.outputAssetId))
    || (node.type === "tiktok" && Boolean(node.assetId));
}

function imageAssetIdForNode(node: WorkspaceNode | undefined) {
  if (!node) return null;
  if (node.type === "asset") return node.mediaKind === "image" ? node.assetId : null;
  if (node.type === "result") return node.mediaKind === "image" ? node.libraryAssetId : null;
  if (node.type === "upload") return node.mediaKind === "image" ? node.assetId : null;
  if (node.type === "frame") return node.frameAssetId;
  if (node.type === "upscale") return node.outputAssetId;
  return null;
}

function videoAssetIdForNode(node: WorkspaceNode | undefined) {
  if (!node) return null;
  if (node.type === "asset") return node.mediaKind === "video" ? node.assetId : null;
  if (node.type === "result") return node.mediaKind === "video" ? node.libraryAssetId : null;
  if (node.type === "upload") return node.mediaKind === "video" ? node.assetId : null;
  if (node.type === "tiktok") return node.assetId;
  return null;
}

function videoDurationForNode(node: WorkspaceNode | undefined) {
  if (!node) return null;
  if (node.type === "asset" || node.type === "result" || node.type === "upload" || node.type === "tiktok") {
    return node.durationSeconds;
  }
  return null;
}

function isEditableTarget(target: EventTarget | null) {
  const element = target instanceof HTMLElement ? target : null;
  return Boolean(element?.closest("input,textarea,select,[contenteditable='true'],[contenteditable='']"));
}

function formatCredits(value: number) {
  if (!Number.isFinite(value)) return "—";
  return value < 10 ? value.toFixed(2) : value.toFixed(1);
}

function waitForVideoEvent(
  video: HTMLVideoElement,
  eventName: "loadedmetadata" | "loadeddata" | "canplay" | "seeked",
  timeoutMs = 15_000,
) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("frame_video_timeout"));
    }, timeoutMs);
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener(eventName, onDone);
      video.removeEventListener("error", onError);
    };
    const onDone = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error("frame_video_error")); };
    video.addEventListener(eventName, onDone, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

async function waitForDecodedVideoFrame(video: HTMLVideoElement, timeoutMs = 4_000) {
  const withFrameCallback = video as HTMLVideoElement & {
    requestVideoFrameCallback?: (callback: () => void) => number;
  };
  if (typeof withFrameCallback.requestVideoFrameCallback === "function") {
    await Promise.race([
      new Promise<void>((resolve) => {
        withFrameCallback.requestVideoFrameCallback!(() => resolve());
      }),
      new Promise<void>((_, reject) => {
        window.setTimeout(() => reject(new Error("frame_decode_timeout")), timeoutMs);
      }),
    ]);
    return;
  }
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
}

async function seekVideo(video: HTMLVideoElement, time: number) {
  const duration = Number.isFinite(video.duration) && video.duration > 0
    ? video.duration
    : video.seekable.length
      ? video.seekable.end(video.seekable.length - 1)
      : 0;
  if (!duration) throw new Error("frame_invalid_video");

  const nextTime = Math.max(0, Math.min(time, Math.max(0, duration - .001)));
  if (Math.abs(video.currentTime - nextTime) >= .015) {
    const pending = waitForVideoEvent(video, "seeked", 8_000);
    video.currentTime = nextTime;
    await pending;
  }
  await waitForDecodedVideoFrame(video, 4_000);
}

function frameScore(context: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = context.getImageData(0, 0, width, height);
  let luminanceSum = 0;
  let luminanceSq = 0;
  let edgeSum = 0;
  let samples = 0;
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const y = data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114;
    gray[p] = y;
    luminanceSum += y;
    luminanceSq += y * y;
    samples += 1;
  }
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx = gray[i + 1] - gray[i - 1];
      const gy = gray[i + width] - gray[i - width];
      edgeSum += Math.abs(gx) + Math.abs(gy);
    }
  }
  const mean = luminanceSum / Math.max(1, samples);
  const variance = luminanceSq / Math.max(1, samples) - mean * mean;
  const exposurePenalty = Math.abs(mean - 128) * .22;
  return edgeSum / Math.max(1, (width - 2) * (height - 2)) + Math.sqrt(Math.max(0, variance)) - exposurePenalty;
}

async function ensureVideoDimensions(video: HTMLVideoElement, timeoutMs = 6_000) {
  if (video.videoWidth > 0 && video.videoHeight > 0) return;
  const started = performance.now();
  while (performance.now() - started < timeoutMs) {
    try {
      if (video.paused) await video.play();
    } catch {
      // Muted local video can still be inspected without autoplay permission.
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, 80));
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      video.pause();
      return;
    }
  }
  video.pause();
  throw new Error("frame_invalid_dimensions");
}

type WasmpegDecoder = {
  width: number;
  height: number;
  fps: number;
  nextFrame(width?: number, height?: number): Uint8ClampedArray | null;
  close(): void;
};

type WasmpegApi = {
  load(options?: { wasmPath?: string }): Promise<void>;
  decode(input: File): Promise<WasmpegDecoder>;
  probe(input: File): Promise<{
    duration: number | null;
    video: { width: number; height: number; fpsNum: number; fpsDen: number };
  }>;
};

let wasmpegFallbackPromise: Promise<WasmpegApi> | null = null;

async function getFrameWasmpeg() {
  if (wasmpegFallbackPromise) return wasmpegFallbackPromise;
  wasmpegFallbackPromise = (async () => {
    try {
      const moduleUrl = "https://esm.sh/@wasmpeg/core@1.0.1";
      const module = await import(/* @vite-ignore */ moduleUrl) as { default: WasmpegApi };
      const api = module.default;
      await api.load({
        wasmPath: "https://cdn.jsdelivr.net/npm/@wasmpeg/core@1.0.1/dist/cpu.js",
      });
      return api;
    } catch (error) {
      wasmpegFallbackPromise = null;
      const detail = error instanceof Error ? error.message : "unknown";
      throw new Error(`frame_wasmpeg_bootstrap_failed:${detail}`);
    }
  })();
  return wasmpegFallbackPromise;
}

async function scoreRgbaFrame(frame: Uint8ClampedArray, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("frame_wasmpeg_canvas_failed");
  const pixels = new Uint8ClampedArray(frame.length); pixels.set(frame);
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  return frameScore(context, width, height);
}

async function extractBestFrameWithWasmpeg(file: File) {
  const api = await getFrameWasmpeg();
  const info = await api.probe(file);
  const decoder = await api.decode(file);

  if (!decoder.width || !decoder.height) {
    decoder.close();
    throw new Error("frame_wasmpeg_invalid_dimensions");
  }

  const scale = Math.min(1, 320 / Math.max(decoder.width, decoder.height));
  const sampleWidth = Math.max(48, Math.round(decoder.width * scale));
  const sampleHeight = Math.max(48, Math.round(decoder.height * scale));
  const fps = Number.isFinite(decoder.fps) && decoder.fps > 0
    ? decoder.fps
    : info.video.fpsDen > 0 && info.video.fpsNum > 0
      ? info.video.fpsNum / info.video.fpsDen
      : 30;
  const sampleEvery = Math.max(1, Math.round(fps * .5));

  let frameIndex = 0;
  let bestFrameIndex = -1;
  let bestScore = -Infinity;
  try {
    for (let frame = decoder.nextFrame(sampleWidth, sampleHeight); frame; frame = decoder.nextFrame(sampleWidth, sampleHeight)) {
      if (frameIndex % sampleEvery === 0) {
        const score = await scoreRgbaFrame(frame, sampleWidth, sampleHeight);
        if (score > bestScore) {
          bestScore = score;
          bestFrameIndex = frameIndex;
        }
      }
      frameIndex += 1;
    }
  } finally {
    decoder.close();
  }

  if (bestFrameIndex < 0) throw new Error("frame_wasmpeg_no_frames");

  const fullDecoder = await api.decode(file);
  let selected: Uint8ClampedArray | null = null;
  try {
    for (let index = 0; index <= bestFrameIndex; index += 1) {
      const frame = fullDecoder.nextFrame();
      if (!frame) break;
      if (index === bestFrameIndex) {
        selected = new Uint8ClampedArray(frame.length); selected.set(frame);
        break;
      }
    }

    if (!selected) throw new Error("frame_wasmpeg_target_missing");

    const canvas = document.createElement("canvas");
    canvas.width = fullDecoder.width;
    canvas.height = fullDecoder.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("frame_wasmpeg_canvas_failed");
    const selectedPixels = new Uint8ClampedArray(selected.length); selectedPixels.set(selected);
    context.putImageData(new ImageData(selectedPixels, fullDecoder.width, fullDecoder.height), 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("frame_wasmpeg_encode_failed")), "image/jpeg", .96);
    });

    return {
      blob,
      timestampSeconds: bestFrameIndex / fps,
      durationSeconds: info.duration ?? (frameIndex > 0 ? frameIndex / fps : bestFrameIndex / fps),
    };
  } finally {
    fullDecoder.close();
  }
}

type LazyFfmpeg = {
  load(options: { coreURL: string; wasmURL: string; classWorkerURL?: string }): Promise<boolean>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  exec(args: string[]): Promise<number>;
  listDir(path: string): Promise<Array<{ name: string; isDir: boolean }>>;
  readFile(path: string): Promise<Uint8Array | string>;
  deleteFile(path: string): Promise<void>;
};

let ffmpegFallbackPromise: Promise<LazyFfmpeg> | null = null;

async function blobUrlFromRemote(url: string, mimeType: string) {
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) throw new Error("frame_ffmpeg_asset_failed");
  const blob = await response.blob();
  return URL.createObjectURL(new Blob([blob], { type: mimeType }));
}

async function ffmpegClassWorkerUrl() {
  const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm";
  const [workerResponse, constResponse, errorsResponse] = await Promise.all([
    fetch(`${base}/worker.js`, { mode: "cors" }),
    fetch(`${base}/const.js`, { mode: "cors" }),
    fetch(`${base}/errors.js`, { mode: "cors" }),
  ]);
  if (!workerResponse.ok || !constResponse.ok || !errorsResponse.ok) {
    throw new Error("frame_ffmpeg_worker_asset_failed");
  }

  const [workerSource, constSource, errorsSource] = await Promise.all([
    workerResponse.text(),
    constResponse.text(),
    errorsResponse.text(),
  ]);
  const constURL = URL.createObjectURL(new Blob([constSource], { type: "text/javascript" }));
  const errorsURL = URL.createObjectURL(new Blob([errorsSource], { type: "text/javascript" }));
  const patchedWorker = workerSource
    .replace("./const.js", constURL)
    .replace("./errors.js", errorsURL);
  const workerURL = URL.createObjectURL(new Blob([patchedWorker], { type: "text/javascript" }));

  return {
    workerURL,
    dispose() {
      URL.revokeObjectURL(workerURL);
      URL.revokeObjectURL(constURL);
      URL.revokeObjectURL(errorsURL);
    },
  };
}

async function getFrameFfmpeg() {
  if (ffmpegFallbackPromise) return ffmpegFallbackPromise;
  ffmpegFallbackPromise = (async () => {
    try {
      const moduleUrl = "https://esm.sh/@ffmpeg/ffmpeg@0.12.15?bundle";
      const ffmpegModule = await import(/* @vite-ignore */ moduleUrl) as {
        FFmpeg: new () => LazyFfmpeg;
      };
      const worker = await ffmpegClassWorkerUrl();
      const [coreURL, wasmURL] = await Promise.all([
        blobUrlFromRemote("https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.js", "text/javascript"),
        blobUrlFromRemote("https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm", "application/wasm"),
      ]);
      const ffmpeg = new ffmpegModule.FFmpeg();
      try {
        await ffmpeg.load({ coreURL, wasmURL, classWorkerURL: worker.workerURL });
        return ffmpeg;
      } finally {
        URL.revokeObjectURL(coreURL);
        URL.revokeObjectURL(wasmURL);
        // FFmpeg creates the Worker synchronously while loading, so the blob URLs
        // can be released after load() resolves.
        worker.dispose();
      }
    } catch (error) {
      ffmpegFallbackPromise = null;
      const detail = error instanceof Error ? error.message : "unknown";
      throw new Error(`frame_ffmpeg_bootstrap_failed:${detail}`);
    }
  })();
  return ffmpegFallbackPromise;
}

async function scoreImageBlob(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(48, Math.round(bitmap.width * scale));
    const height = Math.max(48, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return -Infinity;
    context.drawImage(bitmap, 0, 0, width, height);
    return frameScore(context, width, height);
  } finally {
    bitmap.close();
  }
}

async function extractBestFrameWithFfmpeg(file: File) {
  const ffmpeg = await getFrameFfmpeg();
  const token = crypto.randomUUID().replace(/-/g, "");
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "mp4";
  const inputName = `input-${token}.${ext}`;
  const prefix = `frame-${token}`;
  const outputPattern = `${prefix}-%03d.jpg`;

  await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
  try {
    const code = await ffmpeg.exec([
      "-i", inputName,
      "-vf", "fps=1,scale='min(1280,iw)':-2",
      "-t", "30",
      "-q:v", "2",
      outputPattern,
    ]);
    if (code !== 0) throw new Error("frame_ffmpeg_decode_failed");

    const entries = await ffmpeg.listDir("/");
    const candidates = entries
      .filter((entry) => !entry.isDir && entry.name.startsWith(prefix) && entry.name.endsWith(".jpg"))
      .map((entry) => entry.name)
      .sort();
    if (!candidates.length) throw new Error("frame_ffmpeg_no_frames");

    let best: { name: string; score: number; index: number } | null = null;
    for (let index = 0; index < candidates.length; index += 1) {
      const value = await ffmpeg.readFile(candidates[index]);
      if (typeof value === "string") continue;
      const bytes = new Uint8Array(value.byteLength); bytes.set(value);
      const blob = new Blob([bytes.buffer], { type: "image/jpeg" });
      const score = await scoreImageBlob(blob);
      if (!best || score > best.score) best = { name: candidates[index], score, index };
    }
    if (!best) throw new Error("frame_ffmpeg_no_frames");

    const value = await ffmpeg.readFile(best.name);
    if (typeof value === "string") throw new Error("frame_ffmpeg_read_failed");
    const bytes = new Uint8Array(value.byteLength); bytes.set(value);
    const blob = new Blob([bytes.buffer], { type: "image/jpeg" });

    for (const name of candidates) {
      await ffmpeg.deleteFile(name).catch(() => undefined);
    }

    return {
      blob,
      timestampSeconds: best.index + 1,
      durationSeconds: Math.max(best.index + 1, candidates.length),
    };
  } finally {
    await ffmpeg.deleteFile(inputName).catch(() => undefined);
  }
}

async function extractBestFrame(file: File) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  video.load();

  try {
    if (video.readyState < 1) await waitForVideoEvent(video, "loadedmetadata", 20_000);
    if (video.readyState < 2) await waitForVideoEvent(video, "loadeddata", 20_000);

    // Some MediaRecorder/WebM/fragmented MP4 files expose metadata before their
    // first decoded frame, so dimensions can still be 0 at loadeddata time.
    await ensureVideoDimensions(video);

    // Some MP4/MOV/WebM files report duration late, Infinity, or only expose it via seekable.
    let duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (!duration && video.seekable.length) {
      const seekableEnd = video.seekable.end(video.seekable.length - 1);
      if (Number.isFinite(seekableEnd) && seekableEnd > 0) duration = seekableEnd;
    }

    // Prime Chrome/Safari's decoder before doing random seeks.
    try {
      await video.play();
      await new Promise<void>((resolve) => window.setTimeout(resolve, 140));
      video.pause();
      if (!duration && Number.isFinite(video.duration) && video.duration > 0) duration = video.duration;
    } catch {
      // Muted local video may still refuse play(); a decoded frame may already be available.
    }

    const previewScale = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight));
    const sampleWidth = Math.max(48, Math.round(video.videoWidth * previewScale));
    const sampleHeight = Math.max(48, Math.round(video.videoHeight * previewScale));
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = sampleWidth;
    sampleCanvas.height = sampleHeight;
    const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!sampleContext) throw new Error("frame_canvas_unavailable");

    const safeDuration = duration > 0 ? duration : Math.max(.1, video.currentTime || .1);
    const count = duration > 0 ? Math.min(18, Math.max(8, Math.ceil(duration * 1.5))) : 1;
    let bestTime = duration > 0 ? Math.min(duration * .5, Math.max(.05, duration - .05)) : 0;
    let bestScore = -Infinity;
    let decodedSamples = 0;

    for (let index = 0; index < count; index += 1) {
      const fraction = count === 1 ? .5 : .06 + (.88 * index) / (count - 1);
      const time = duration > 0
        ? Math.max(.01, Math.min(duration - .01, duration * fraction))
        : 0;
      try {
        await seekVideo(video, time);
        sampleContext.drawImage(video, 0, 0, sampleWidth, sampleHeight);
        const score = frameScore(sampleContext, sampleWidth, sampleHeight);
        decodedSamples += 1;
        if (score > bestScore) {
          bestScore = score;
          bestTime = time;
        }
      } catch {
        // One broken seek should not abort the entire video analysis.
      }
    }

    // If random-access seeking is flaky, fall back to a simple decodable frame.
    if (!decodedSamples) {
      const fallbackTimes = duration > 0
        ? [Math.min(.1, duration * .05), duration * .5, Math.max(.01, duration - .08)]
        : [0];
      let recovered = false;
      for (const time of fallbackTimes) {
        try {
          await seekVideo(video, time);
          sampleContext.drawImage(video, 0, 0, sampleWidth, sampleHeight);
          bestTime = time;
          recovered = true;
          break;
        } catch {
          // Try the next safe point.
        }
      }
      if (!recovered) throw new Error("frame_no_decodable_frame");
    }

    try {
      await seekVideo(video, bestTime);
    } catch {
      // Keep the last successfully decoded frame if seeking back to the winner fails.
    }

    const output = document.createElement("canvas");
    output.width = video.videoWidth;
    output.height = video.videoHeight;
    const outputContext = output.getContext("2d");
    if (!outputContext) throw new Error("frame_canvas_unavailable");
    outputContext.drawImage(video, 0, 0, output.width, output.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      output.toBlob((value) => value ? resolve(value) : reject(new Error("frame_encode_failed")), "image/jpeg", .96);
    });

    return {
      blob,
      timestampSeconds: bestTime,
      durationSeconds: duration > 0 ? duration : safeDuration,
    };
  } finally {
    URL.revokeObjectURL(url);
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
}

async function naturalUpscale(blob: Blob, scale: 2 | 4) {
  const bitmap = await createImageBitmap(blob);
  try {
    const sourceWidth = bitmap.width;
    const sourceHeight = bitmap.height;
    const outputWidth = sourceWidth * scale;
    const outputHeight = sourceHeight * scale;
    if (!sourceWidth || !sourceHeight) throw new Error("upscale_invalid_image");
    if (outputWidth > 8192 || outputHeight > 8192 || outputWidth * outputHeight > 36_000_000) {
      throw new Error("upscale_output_too_large");
    }

    let current: CanvasImageSource = bitmap;
    let currentWidth = sourceWidth;
    let currentHeight = sourceHeight;
    const steps = scale === 4 ? 2 : 1;
    let lastCanvas: HTMLCanvasElement | null = null;

    for (let step = 0; step < steps; step += 1) {
      const next = document.createElement("canvas");
      const targetWidth = Math.round(currentWidth * 2);
      const targetHeight = Math.round(currentHeight * 2);
      next.width = targetWidth;
      next.height = targetHeight;
      const context = next.getContext("2d", { willReadFrequently: targetWidth * targetHeight <= 10_000_000 });
      if (!context) throw new Error("upscale_canvas_unavailable");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(current, 0, 0, currentWidth, currentHeight, 0, 0, targetWidth, targetHeight);
      current = next;
      currentWidth = targetWidth;
      currentHeight = targetHeight;
      lastCanvas = next;
    }

    if (!lastCanvas) throw new Error("upscale_canvas_unavailable");

    // Leve unsharp de 4 vizinhos: recupera definição sem inventar textura/rosto.
    if (outputWidth * outputHeight <= 10_000_000) {
      const context = lastCanvas.getContext("2d", { willReadFrequently: true });
      if (context) {
        const image = context.getImageData(0, 0, outputWidth, outputHeight);
        const pixels = image.data;
        const source = new Uint8ClampedArray(pixels);
        const amount = .10;
        for (let y = 1; y < outputHeight - 1; y += 1) {
          for (let x = 1; x < outputWidth - 1; x += 1) {
            const index = (y * outputWidth + x) * 4;
            const left = index - 4;
            const right = index + 4;
            const up = index - outputWidth * 4;
            const down = index + outputWidth * 4;
            for (let channel = 0; channel < 3; channel += 1) {
              const center = source[index + channel];
              const neighbors = source[left + channel] + source[right + channel] + source[up + channel] + source[down + channel];
              pixels[index + channel] = Math.max(0, Math.min(255, center * (1 + 4 * amount) - neighbors * amount));
            }
          }
        }
        context.putImageData(image, 0, 0);
      }
    }

    const output = await new Promise<Blob>((resolve, reject) => {
      lastCanvas!.toBlob((value) => value ? resolve(value) : reject(new Error("upscale_encode_failed")), "image/jpeg", .96);
    });
    return { blob: output, sourceWidth, sourceHeight, outputWidth, outputHeight };
  } finally {
    bitmap.close();
  }
}

async function stripAudioTrack(blob: Blob, durationHint: number | null) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  try {
    if (video.readyState < 1) await waitForVideoEvent(video, "loadedmetadata", 20_000);
    if (video.readyState < 2) await waitForVideoEvent(video, "loadeddata", 20_000);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : durationHint;
    if (!video.videoWidth || !video.videoHeight || !duration) throw new Error("tiktok_transcode_invalid_video");

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("tiktok_transcode_canvas");

    const stream = canvas.captureStream(30);
    const mimeCandidates = [
      "video/mp4;codecs=avc1.42E01E",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    const mimeType = mimeCandidates.find((value) => MediaRecorder.isTypeSupported(value)) ?? "";
    if (!mimeType) throw new Error("tiktok_transcode_unsupported");

    const maxBytes = 44 * 1024 * 1024;
    const targetBitrate = Math.max(2_000_000, Math.min(10_000_000, Math.floor((maxBytes * 8) / Math.max(1, duration))));
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: targetBitrate });
    const chunks: BlobPart[] = [];
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size) chunks.push(event.data);
    });

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.addEventListener("error", () => reject(new Error("tiktok_transcode_failed")), { once: true });
      recorder.addEventListener("stop", () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType })), { once: true });
    });

    let raf = 0;
    const draw = () => {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (!video.ended) raf = window.requestAnimationFrame(draw);
    };

    recorder.start(1000);
    raf = window.requestAnimationFrame(draw);
    await video.play();
    await new Promise<void>((resolve, reject) => {
      video.addEventListener("ended", () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error("tiktok_transcode_failed")), { once: true });
    });
    window.cancelAnimationFrame(raf);
    if (recorder.state !== "inactive") recorder.stop();
    return await done;
  } finally {
    URL.revokeObjectURL(url);
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
}

export function CanvasPage({ project, onBack, theme, onTheme }: Props) {
  const [state, dispatch] = useReducer(canvasWorkspaceReducer, INITIAL_CANVAS_WORKSPACE_STATE);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState<ModelMenu>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [mediaPreview, setMediaPreview] = useState<{ src: string; title: string } | null>(null);
  const [nodeModelMenuOpenId, setNodeModelMenuOpenId] = useState<string | null>(null);
  const [mentionMenu, setMentionMenu] = useState<MentionMenuState | null>(null);
  const [composerMentionNodeIds, setComposerMentionNodeIds] = useState<string[]>([]);
  const [pendingConnectionSourceId, setPendingConnectionSourceId] = useState<string | null>(null);
  const [connectionPreview, setConnectionPreview] = useState<{ sourceId: string; x: number; y: number } | null>(null);
  const [uploadTargetNodeId, setUploadTargetNodeId] = useState<string | null>(null);
  const [uploadReferenceGroupId, setUploadReferenceGroupId] = useState<string | null>(null);
  const [frameUploadTargetNodeId, setFrameUploadTargetNodeId] = useState<string | null>(null);
  const [upscaleUploadTargetNodeId, setUpscaleUploadTargetNodeId] = useState<string | null>(null);
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [dna, setDna] = useState<DnaProfile | null>(null);
  const [, setResourceLoading] = useState(false);
  const [, setResourceError] = useState("");
  const [generationSubmitting, setGenerationSubmitting] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [providerCredits, setProviderCredits] = useState<number | null>(null);
  const providerCreditsRef = useRef<number | null>(null);
  const [providerCreditsState, setProviderCreditsState] = useState<"loading" | "ready" | "error">("loading");
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<PanState | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const panFrameRef = useRef<number | null>(null);
  const pendingDragRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const pendingPanRef = useRef<{ x: number; y: number } | null>(null);
  const wheelPanRef = useRef<{ x: number; y: number } | null>(null);
  const wheelFrameRef = useRef<number | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const frameInputRef = useRef<HTMLInputElement | null>(null);
  const upscaleInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const stateRef = useRef(state);
  const [nodeGeometries, setNodeGeometries] = useState<Record<string, NodeGeometry>>({});

  async function refreshProviderCredits(force = false) {
    if (providerCreditsRef.current === null) setProviderCreditsState("loading");
    try {
      const response = await fetch(`/api/provider-account${force ? "?refresh=1" : ""}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({})) as {
        credits?: number;
        retryAfterSeconds?: number;
      };
      if (!response.ok) {
        const retryAfter = Number(payload.retryAfterSeconds);
        if (response.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0) {
          setProviderCreditsState(providerCreditsRef.current === null ? "loading" : "ready");
          window.setTimeout(
            () => void refreshProviderCredits(false),
            (Math.min(180, Math.max(2, retryAfter)) + 1) * 1000,
          );
          return null;
        }
        throw new Error("provider_credits_failed");
      }
      if (typeof payload.credits !== "number" || !Number.isFinite(payload.credits)) throw new Error("provider_credits_missing");
      providerCreditsRef.current = payload.credits;
      setProviderCredits(payload.credits);
      setProviderCreditsState("ready");
      return payload.credits;
    } catch {
      setProviderCreditsState(providerCreditsRef.current === null ? "error" : "ready");
      return null;
    }
  }

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const activeJobsKey = useMemo(() => state.nodes
    .filter((node): node is WorkspaceGenerationNode =>
      node.type === "generation" &&
      node.jobIds.length > 0 &&
      (node.status === "queued" || node.status === "running")
    )
    .map((node) => `${node.id}:${node.status}:${node.jobIds.join(",")}`)
    .join("|"), [state.nodes]);

  function expandedInputNodes(targetId: string) {
    const sourceIds = state.edges
      .filter((edge) => edge.target === targetId && (edge.role === "reference" || edge.role === "identity"))
      .map((edge) => edge.source);
    const expanded: WorkspaceNode[] = [];
    const seen = new Set<string>();

    const add = (node: WorkspaceNode | undefined) => {
      if (!node || seen.has(node.id)) return;
      if (node.type === "references") {
        seen.add(node.id);
        for (const memberId of node.memberNodeIds) add(state.nodes.find((item) => item.id === memberId));
        return;
      }
      seen.add(node.id);
      expanded.push(node);
    };

    for (const sourceId of sourceIds) add(state.nodes.find((node) => node.id === sourceId));
    return expanded;
  }

  function generationVideoSource(targetId: string) {
    return expandedInputNodes(targetId).find((node) => isReusableMediaNode(node) && node.mediaKind === "video");
  }

  function generationHasVideoSource(targetId: string) {
    return Boolean(generationVideoSource(targetId));
  }

  const composerMentionNodes = composerMentionNodeIds
    .map((id) => state.nodes.find((node) => node.id === id))
    .filter((node): node is WorkspaceNode => Boolean(node));
  const composerVideoSource = composerMentionNodes.find((node) => isReusableMediaNode(node) && node.mediaKind === "video");
  const hasVideoSource = Boolean(composerVideoSource);
  const sourceVideoDuration = videoDurationForNode(composerVideoSource);

  const connectedReferenceCount = useMemo(() => {
    const explicit = composerMentionNodeIds
      .map((id) => state.nodes.find((node) => node.id === id))
      .filter((node): node is WorkspaceNode => Boolean(node));
    return explicit.length;
  }, [composerMentionNodeIds, state.nodes]);

  const creditEstimate = useMemo(() => {
    const quantity = state.settings.quantity;
    if (state.settings.mode === "image") {
      return {
        credits: estimatedImageCredits({
          model: state.settings.image.model,
          quality: state.settings.image.quality,
          resolution: state.settings.resolution,
        }) * quantity,
        message: null as string | null,
      };
    }
    if (hasVideoSource) {
      if (!sourceVideoDuration) {
        return { credits: null, message: "Conecte um vídeo com duração conhecida para estimar o Motion." };
      }
      return {
        credits: estimatedMotionCredits(sourceVideoDuration, state.settings.video.motionResolution) * quantity,
        message: null,
      };
    }
    return {
      credits: estimatedImageAnimationCredits({
        model: state.settings.video.model,
        resolution: state.settings.video.resolution,
        durationSeconds: state.settings.video.durationSeconds,
      }) * quantity,
      message: null,
    };
  }, [hasVideoSource, sourceVideoDuration, state.settings]);

  function generationCost(kind: "image" | "video", targetId?: string) {
    const quantity = state.settings.quantity;
    if (kind === "image") {
      const perOutput = estimatedImageCredits({
        model: state.settings.image.model,
        quality: state.settings.image.quality,
        resolution: state.settings.resolution,
      });
      return { total: perOutput * quantity, perOutput, message: null as string | null };
    }

    const explicitVideo = targetId ? generationVideoSource(targetId) : composerVideoSource;
    if (explicitVideo && isReusableMediaNode(explicitVideo)) {
      const explicitDuration = videoDurationForNode(explicitVideo);
      if (!explicitDuration) {
        return { total: null, perOutput: null, message: "O vídeo conectado precisa ter duração conhecida." };
      }
      const perOutput = estimatedMotionCredits(explicitDuration, state.settings.video.motionResolution);
      return { total: perOutput * quantity, perOutput, message: null };
    }

    const perOutput = estimatedImageAnimationCredits({
      model: state.settings.video.model,
      resolution: state.settings.video.resolution,
      durationSeconds: state.settings.video.durationSeconds,
    });
    return { total: perOutput * quantity, perOutput, message: null };
  }

  useEffect(() => {
    let cancelled = false;
    void refreshProviderCredits(false);

    const timer = window.setInterval(() => {
      if (!cancelled && document.visibilityState === "visible") void refreshProviderCredits(false);
    }, 60_000);

    function onVisible() {
      if (!cancelled && document.visibilityState === "visible") void refreshProviderCredits(false);
    }
    function onFocus() {
      if (!cancelled) void refreshProviderCredits(false);
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    setSaveStatus("idle");
    setSelectedNodeId(null);
    dispatch({ type: "load", value: INITIAL_CANVAS_WORKSPACE_STATE });

    void fetch(`/api/projects/${project.id}/workspace`)
      .then(async (response) => {
        if (!response.ok) throw new Error("workspace_load_failed");
        return response.json() as Promise<{ snapshot: WorkspaceSnapshot | null }>;
      })
      .then((payload) => {
        if (cancelled) return;
        if (payload.snapshot) dispatch({ type: "load", value: keepWorkspaceVisible(payload.snapshot) });
        setHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setHydrated(true);
        setSaveStatus("error");
      });

    return () => { cancelled = true; };
  }, [project.id]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      setSaveStatus("saving");
      void fetch(`/api/projects/${project.id}/workspace`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot: state }),
      }).then((response) => {
        if (!response.ok) throw new Error("workspace_save_failed");
        setSaveStatus("saved");
      }).catch(() => setSaveStatus("error"));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [hydrated, project.id, state]);

  useEffect(() => {
    const controller = new AbortController();
    setResourceLoading(true);
    setResourceError("");

    void Promise.all([
      fetch("/api/library", { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error("library_load_failed");
        return response.json() as Promise<{ assets: LibraryAsset[] }>;
      }),
      fetch("/api/dna/maju", { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error("dna_load_failed");
        return response.json() as Promise<{ profile: DnaProfile }>;
      }),
    ]).then(([libraryPayload, dnaPayload]) => {
      setAssets(libraryPayload.assets);
      setDna(dnaPayload.profile);
      setResourceLoading(false);
    }).catch((error) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setResourceLoading(false);
      setResourceError("Não foi possível carregar Biblioteca e DNA.");
    });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!activeJobsKey) return;
    const active = stateRef.current.nodes.filter(
      (node): node is WorkspaceGenerationNode =>
        node.type === "generation" &&
        node.jobIds.length > 0 &&
        (node.status === "queued" || node.status === "running"),
    );
    if (!active.length) return;

    let cancelled = false;
    async function poll() {
      for (const generation of active) {
        const payloads: JobResponse[] = [];
        for (const jobId of generation.jobIds) {
          try {
            const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
            if (!response.ok) continue;
            payloads.push(await response.json() as JobResponse);
          } catch {
            // transient failure: keep polling
          }
        }
        if (cancelled || !payloads.length) continue;

        for (const payload of payloads) {
          if (!payload.result || !payload.result.libraryAssetId) continue;
          const currentState = stateRef.current;
          if (currentState.nodes.some((node) => node.type === "result" && node.jobId === payload.job.id)) continue;

          const source = currentState.nodes.find(
            (node): node is WorkspaceGenerationNode => node.id === generation.id && node.type === "generation",
          );
          const resultIndex = currentState.nodes.filter(
            (node) => node.type === "result" && generation.jobIds.includes(node.jobId),
          ).length;
          const value: WorkspaceResultNode = {
            id: payload.result.resultNodeId,
            type: "result",
            x: (source?.x ?? 160) + 280 + resultIndex * 34,
            y: (source?.y ?? 120) + resultIndex * 36,
            resultId: payload.result.id,
            libraryAssetId: payload.result.libraryAssetId,
            name: generation.prompt.trim().slice(0, 120) || (payload.result.mediaKind === "video" ? "Vídeo gerado" : "Imagem gerada"),
            mediaKind: payload.result.mediaKind,
            durationSeconds: payload.result.durationSeconds,
            jobId: payload.job.id,
          };
          dispatch({
            type: "upsertResultNode",
            value,
            edge: {
              id: `result:${generation.id}:${value.id}`,
              source: generation.id,
              target: value.id,
              role: "result",
            },
          });
        }

        const statuses = payloads.map((payload) => payload.job.status);
        const allDone = statuses.length === generation.jobIds.length &&
          statuses.every((status) => status === "succeeded" || status === "failed");
        if (allDone) {
          const failed = payloads.find((payload) => payload.job.status === "failed");
          dispatch({
            type: "patchGenerationNode",
            id: generation.id,
            patch: {
              status: failed ? "failed" : "succeeded",
              errorCode: failed?.job.errorCode ?? null,
            },
          });

          // Ask for the real provider balance once billing has had a moment to settle.
          // If PoYo rate-limits the balance endpoint, refreshProviderCredits respects Retry-After
          // and schedules the next safe read instead of hammering the provider.
          if (!failed) {
            window.setTimeout(() => void refreshProviderCredits(true), 3000);
          } else {
            void refreshProviderCredits(false);
          }
        } else if (statuses.some((status) => status === "running")) {
          dispatch({ type: "patchGenerationNode", id: generation.id, patch: { status: "running", errorCode: null } });
        }
      }
    }

    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJobsKey]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (mediaPreview) {
          setMediaPreview(null);
          return;
        }
        setSettingsOpen(false);
        setResourcesOpen(false);
        setModelMenuOpen(null);
        setNodeModelMenuOpenId(null);
        setSelectedNodeId(null);
        return;
      }
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (isEditableTarget(event.target) || !selectedNodeId) return;
      const selected = state.nodes.find((node) => node.id === selectedNodeId);
      if (!selected) {
        setSelectedNodeId(null);
        return;
      }
      if (selected.type === "generation" && (selected.status === "queued" || selected.status === "running")) return;
      event.preventDefault();
      dispatch({ type: "removeNode", id: selectedNodeId });
      setSelectedNodeId(null);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mediaPreview, selectedNodeId, state.nodes]);

  function visibleNodePosition(index = stateRef.current.nodes.length, clientPoint?: { x: number; y: number }) {
    const viewport = stateRef.current.viewport;
    const zoom = viewport.zoom || 1;
    const rect = stageRef.current?.getBoundingClientRect();
    if (clientPoint && rect) {
      return {
        x: snapWorldPixel((clientPoint.x - rect.left - viewport.x) / zoom, zoom),
        y: snapWorldPixel((clientPoint.y - rect.top - viewport.y) / zoom, zoom),
      };
    }
    const local = nextCanvasNodePosition(index, rect?.width ?? window.innerWidth);
    return {
      x: snapWorldPixel((local.x - viewport.x) / zoom, zoom),
      y: snapWorldPixel((local.y - viewport.y) / zoom, zoom),
    };
  }

  function addAsset(asset: LibraryAsset, position = visibleNodePosition()) {
    dispatch({
      type: "addAssetNode",
      value: {
        id: crypto.randomUUID(),
        type: "asset",
        x: position.x,
        y: position.y,
        assetId: asset.id,
        name: asset.name,
        mediaKind: mediaKind(asset),
        durationSeconds: asset.durationSeconds ?? null,
      },
    });
    setResourcesOpen(false);
  }

  function addDna(position = visibleNodePosition()) {
    if (!dna) return;
    dispatch({
      type: "addDnaNode",
      value: {
        id: crypto.randomUUID(),
        type: "dna",
        x: position.x,
        y: position.y,
        profileId: "maju",
        name: "MAJU",
        identityBoardAssetId: dna.identityBoard?.id ?? null,
      },
    });
    setResourcesOpen(false);
  }

  function addTextNode(position = visibleNodePosition()) {
    const value: WorkspaceTextNode = {
      id: crypto.randomUUID(),
      type: "text",
      x: position.x,
      y: position.y,
      text: "",
    };
    dispatch({ type: "addTextNode", value });
    setSelectedNodeId(value.id);
    setResourcesOpen(false);
  }

  function addReferenceGroupNode(position = visibleNodePosition()) {
    const memberNodeIds = stateRef.current.nodes
      .filter((node) => isReusableMediaNode(node))
      .map((node) => node.id)
      .slice(0, 10);
    const value: WorkspaceReferenceGroupNode = {
      id: crypto.randomUUID(),
      type: "references",
      x: position.x,
      y: position.y,
      name: "Várias Referências",
      memberNodeIds,
    };
    dispatch({ type: "addReferenceGroupNode", value });
    setSelectedNodeId(value.id);
    setResourcesOpen(false);
  }

  function addFrameNode(position = visibleNodePosition(), openPicker = true) {
    const id = crypto.randomUUID();
    const value: WorkspaceFrameNode = {
      id,
      type: "frame",
      x: position.x,
      y: position.y,
      sourceAssetId: null,
      frameAssetId: null,
      sourceName: "Frame",
      name: "Frame",
      mediaKind: "image",
      timestampSeconds: null,
      status: "empty",
    };
    dispatch({ type: "addFrameNode", value });
    setSelectedNodeId(id);
    setResourcesOpen(false);
    if (openPicker) {
      setFrameUploadTargetNodeId(id);
      window.setTimeout(() => frameInputRef.current?.click(), 0);
    }
  }

  async function uploadLibraryAsset(file: File, kind: "video" | "prepared" | "generated_image", name: string, durationSeconds?: number | null) {
    const form = new FormData();
    form.set("file", file);
    form.set("kind", kind);
    form.set("name", name);
    if (durationSeconds && Number.isFinite(durationSeconds)) form.set("durationSeconds", String(durationSeconds));
    const response = await fetch("/api/library", { method: "POST", body: form });
    if (!response.ok) throw new Error("library_upload_failed");
    const payload = await response.json() as { asset?: LibraryAsset };
    if (!payload.asset) throw new Error("library_asset_missing");
    setAssets((current) => [payload.asset!, ...current.filter((asset) => asset.id !== payload.asset!.id)]);
    return payload.asset;
  }

  async function processFrameVideo(nodeId: string, file: File) {
    if (!file.type.startsWith("video/")) {
      setGenerationError("O node Frame aceita somente vídeo.");
      return;
    }
    const displayName = file.name.replace(/\.[^.]+$/, "") || "Frame";
    dispatch({ type: "patchFrameNode", id: nodeId, patch: { status: "analyzing", sourceName: displayName, name: displayName } });
    try {
      let extracted: Awaited<ReturnType<typeof extractBestFrame>>;
      try {
        extracted = await extractBestFrame(file);
      } catch (nativeError) {
        const code = nativeError instanceof Error ? nativeError.message : "frame_failed";
        const shouldFallback = code === "frame_video_error"
          || code === "frame_video_timeout"
          || code === "frame_decode_timeout"
          || code === "frame_no_decodable_frame"
          || code === "frame_invalid_dimensions"
          || code === "frame_invalid_video";
        if (!shouldFallback) throw nativeError;
        dispatch({ type: "patchFrameNode", id: nodeId, patch: { status: "analyzing" } });
        try {
          extracted = await extractBestFrameWithWasmpeg(file);
        } catch (wasmpegError) {
          try {
            extracted = await extractBestFrameWithFfmpeg(file);
          } catch (fallbackError) {
            const primaryCode = wasmpegError instanceof Error ? wasmpegError.message : "frame_wasmpeg_failed";
            const fallbackCode = fallbackError instanceof Error ? fallbackError.message : "frame_ffmpeg_failed";
            throw new Error(`frame_decoder_fallbacks_failed:${primaryCode}|${fallbackCode}`);
          }
        }
      }
      const baseName = file.name.replace(/\.[^.]+$/, "") || "video";
      // Keep the source video local, like dedicated frame-extractor tools.
      // Uploading the entire video here was unnecessary and made large MOV/MP4 files fail
      // after the frame had already been extracted successfully.
      const frameFile = new File([extracted.blob], `${baseName}-frame.jpg`, { type: "image/jpeg", lastModified: Date.now() });
      const frameAsset = await uploadLibraryAsset(frameFile, "prepared", `${baseName} · frame`);
      dispatch({
        type: "patchFrameNode",
        id: nodeId,
        patch: {
          sourceAssetId: null,
          frameAssetId: frameAsset.id,
          sourceName: baseName,
          name: `${baseName} · frame`,
          timestampSeconds: extracted.timestampSeconds,
          status: "ready",
        },
      });
    } catch (error) {
      dispatch({ type: "patchFrameNode", id: nodeId, patch: { status: "failed" } });
      const code = error instanceof Error ? error.message : "frame_failed";
      setGenerationError(
        code === "frame_video_error" || code === "frame_video_timeout" || code === "frame_decode_timeout" || code === "frame_no_decodable_frame"
          ? "O Studio não conseguiu decodificar esse vídeo. Tente novamente; se persistir, use MP4/H.264."
          : code === "frame_invalid_dimensions"
            ? "O vídeo abriu, mas o navegador não conseguiu obter as dimensões do primeiro frame."
            : code === "frame_invalid_video"
              ? "Esse arquivo abriu, mas não trouxe dados válidos para extrair um frame."
              : code.startsWith("frame_wasmpeg") || code.startsWith("frame_ffmpeg") || code.startsWith("frame_decoder_fallbacks_failed")
                ? "O Studio tentou os decoders compatíveis com HEVC/H.265, mas não conseguiu extrair esse vídeo."
                : "Não foi possível extrair o melhor frame desse vídeo."
      );
    }
  }

  function addUpscaleNode(position = visibleNodePosition(), openPicker = true) {
    const id = crypto.randomUUID();
    const value: WorkspaceUpscaleNode = {
      id,
      type: "upscale",
      x: position.x,
      y: position.y,
      sourceAssetId: null,
      outputAssetId: null,
      name: "Upscale",
      mediaKind: "image",
      scale: 2,
      sourceWidth: null,
      sourceHeight: null,
      outputWidth: null,
      outputHeight: null,
      status: "empty",
    };
    dispatch({ type: "addUpscaleNode", value });
    setSelectedNodeId(id);
    setResourcesOpen(false);
    if (openPicker) {
      setUpscaleUploadTargetNodeId(id);
      window.setTimeout(() => upscaleInputRef.current?.click(), 0);
    }
  }

  async function loadImageDimensions(assetId: string) {
    const response = await fetch(`/api/library/${assetId}/content`, { cache: "no-store" });
    if (!response.ok) throw new Error("upscale_source_load_failed");
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);
    try {
      return { width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  }

  async function setUpscaleSource(nodeId: string, assetId: string, name = "Upscale") {
    try {
      const dimensions = await loadImageDimensions(assetId);
      dispatch({
        type: "patchUpscaleNode",
        id: nodeId,
        patch: {
          sourceAssetId: assetId,
          outputAssetId: null,
          name,
          sourceWidth: dimensions.width,
          sourceHeight: dimensions.height,
          outputWidth: null,
          outputHeight: null,
          status: "ready",
        },
      });
    } catch {
      dispatch({ type: "patchUpscaleNode", id: nodeId, patch: { status: "failed" } });
      setGenerationError("Não foi possível abrir a imagem para upscale.");
    }
  }

  async function uploadUpscaleSource(nodeId: string, file: File) {
    if (!file.type.startsWith("image/")) {
      setGenerationError("O node Upscale aceita somente imagem.");
      return;
    }
    try {
      const baseName = file.name.replace(/\.[^.]+$/, "") || "imagem";
      const sourceAsset = await uploadLibraryAsset(file, "generated_image", baseName);
      await setUpscaleSource(nodeId, sourceAsset.id, baseName);
    } catch {
      dispatch({ type: "patchUpscaleNode", id: nodeId, patch: { status: "failed" } });
      setGenerationError("Não foi possível enviar a imagem para upscale.");
    }
  }

  async function runUpscale(node: WorkspaceUpscaleNode) {
    if (!node.sourceAssetId || node.status === "processing") return;
    dispatch({ type: "patchUpscaleNode", id: node.id, patch: { status: "processing" } });
    setGenerationError("");
    try {
      const response = await fetch(`/api/library/${node.sourceAssetId}/content`, { cache: "no-store" });
      if (!response.ok) throw new Error("upscale_source_load_failed");
      const sourceBlob = await response.blob();
      const result = await naturalUpscale(sourceBlob, node.scale);
      const resultFile = new File(
        [result.blob],
        `${node.name || "imagem"}-upscale-${node.scale}x.jpg`,
        { type: "image/jpeg", lastModified: Date.now() },
      );
      const outputAsset = await uploadLibraryAsset(resultFile, "prepared", `${node.name || "Imagem"} · Upscale ${node.scale}x`);
      dispatch({
        type: "patchUpscaleNode",
        id: node.id,
        patch: {
          outputAssetId: outputAsset.id,
          sourceWidth: result.sourceWidth,
          sourceHeight: result.sourceHeight,
          outputWidth: result.outputWidth,
          outputHeight: result.outputHeight,
          status: "done",
        },
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "upscale_failed";
      dispatch({ type: "patchUpscaleNode", id: node.id, patch: { status: "failed" } });
      setGenerationError(code === "upscale_output_too_large"
        ? "A imagem ficaria grande demais neste dispositivo. Use 2x ou uma imagem menor."
        : "Não foi possível fazer o upscale.");
    }
  }

  function addTikTokNode(position = visibleNodePosition()) {
    const value: WorkspaceTikTokNode = {
      id: crypto.randomUUID(),
      type: "tiktok",
      x: position.x,
      y: position.y,
      url: "",
      audioMode: "with_audio",
      assetId: null,
      name: "TikTok",
      mediaKind: "video",
      durationSeconds: null,
      width: null,
      height: null,
      status: "empty",
    };
    dispatch({ type: "addTikTokNode", value });
    setSelectedNodeId(value.id);
    setResourcesOpen(false);
  }

  async function runTikTokDownload(node: WorkspaceTikTokNode) {
    const url = node.url.trim();
    if (!url || node.status === "resolving" || node.status === "processing") return;
    setGenerationError("");
    dispatch({ type: "patchTikTokNode", id: node.id, patch: { status: "resolving", assetId: null } });

    try {
      // Resolve and fetch in one backend request. The previous two-step flow
      // resolved the same TikTok twice and could be rate-limited between calls.
      const videoResponse = await fetch("/api/tiktok/video", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!videoResponse.ok) {
        const failed = await videoResponse.json().catch(() => ({})) as { error?: string };
        throw new Error(failed.error || "tiktok_download_failed");
      }

      const numberHeader = (name: string) => {
        const value = Number(videoResponse.headers.get(name) || "");
        return Number.isFinite(value) && value > 0 ? value : null;
      };
      const encodedTitle = videoResponse.headers.get("x-majustudio-title");
      let resolvedName = "TikTok";
      if (encodedTitle) {
        try { resolvedName = decodeURIComponent(encodedTitle); } catch { resolvedName = encodedTitle; }
      }
      const metadata = {
        name: resolvedName,
        durationSeconds: numberHeader("x-majustudio-duration"),
        width: numberHeader("x-majustudio-width"),
        height: numberHeader("x-majustudio-height"),
      };

      let blob = await videoResponse.blob();
      let extension = "mp4";
      if (node.audioMode === "without_audio") {
        dispatch({ type: "patchTikTokNode", id: node.id, patch: { status: "processing" } });
        blob = await stripAudioTrack(blob, metadata.durationSeconds ?? null);
        extension = blob.type.includes("mp4") ? "mp4" : "webm";
      }

      const baseName = (metadata.name || "TikTok").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "TikTok";
      const suffix = node.audioMode === "without_audio" ? " · sem áudio" : " · com áudio";
      const file = new File([blob], `${baseName}${node.audioMode === "without_audio" ? "-sem-audio" : ""}.${extension}`, {
        type: blob.type || (extension === "mp4" ? "video/mp4" : "video/webm"),
        lastModified: Date.now(),
      });
      const asset = await uploadLibraryAsset(file, "video", `${baseName}${suffix}`, metadata.durationSeconds ?? null);
      dispatch({
        type: "patchTikTokNode",
        id: node.id,
        patch: {
          assetId: asset.id,
          name: baseName,
          durationSeconds: metadata.durationSeconds ?? asset.durationSeconds ?? null,
          width: metadata.width ?? null,
          height: metadata.height ?? null,
          status: "ready",
        },
      });
    } catch (error) {
      dispatch({ type: "patchTikTokNode", id: node.id, patch: { status: "failed" } });
      const code = error instanceof Error ? error.message : "tiktok_download_failed";
      setGenerationError(
        code === "invalid_tiktok_url"
          ? "Cole um link válido de vídeo do TikTok."
          : code === "video_too_large"
            ? "Esse vídeo é grande demais para importar no Studio."
            : code.startsWith("tiktok_transcode")
              ? "Não foi possível remover o áudio deste vídeo no navegador. Tente a opção Com áudio."
              : `Não foi possível baixar esse vídeo do TikTok. Código: ${code}`
      );
    }
  }

  function addUploadNode(position = visibleNodePosition(), openPicker = true) {
    const id = crypto.randomUUID();
    const value: WorkspaceUploadNode = {
      id,
      type: "upload",
      x: position.x,
      y: position.y,
      assetId: null,
      name: "Upload",
      mediaKind: null,
      durationSeconds: null,
    };
    dispatch({ type: "addUploadNode", value });
    setSelectedNodeId(id);
    setResourcesOpen(false);
    if (openPicker) {
      setUploadTargetNodeId(id);
      window.setTimeout(() => uploadInputRef.current?.click(), 0);
    }
  }

  async function uploadFileIntoNode(nodeId: string, file: File) {
    const kind = file.type.startsWith("video/") ? "video" : "generated_image";
    const form = new FormData();
    form.set("file", file);
    form.set("kind", kind);
    form.set("name", file.name.replace(/\.[^.]+$/, ""));
    const response = await fetch("/api/library", { method: "POST", body: form });
    if (!response.ok) throw new Error("canvas_upload_failed");
    const payload = await response.json() as { asset?: LibraryAsset };
    if (!payload.asset) throw new Error("canvas_upload_missing_asset");
    setAssets((current) => [payload.asset!, ...current.filter((asset) => asset.id !== payload.asset!.id)]);
    dispatch({
      type: "patchUploadNode",
      id: nodeId,
      patch: {
        assetId: payload.asset.id,
        name: payload.asset.name,
        mediaKind: mediaKind(payload.asset),
        durationSeconds: payload.asset.durationSeconds ?? null,
      },
    });
  }

  function addConnection(sourceId: string, targetId: string) {
    if (!sourceId || sourceId === targetId) return;
    const source = stateRef.current.nodes.find((node) => node.id === sourceId);
    const target = stateRef.current.nodes.find((node) => node.id === targetId);
    if (!source || !target || (target.type !== "generation" && target.type !== "upscale" && target.type !== "frame")) return;

    if (target.type === "upscale") {
      const assetId = imageAssetIdForNode(source);
      if (!assetId) {
        setGenerationError("O Upscale aceita somente uma saída de imagem.");
        return;
      }
      for (const edge of stateRef.current.edges.filter((edge) => edge.target === targetId)) {
        dispatch({ type: "removeEdge", id: edge.id });
      }
      dispatch({
        type: "addEdge",
        value: { id: crypto.randomUUID(), source: sourceId, target: targetId, role: "reference" },
      });
      const sourceName = source.type === "frame"
        ? source.sourceName
        : "name" in source && typeof source.name === "string"
          ? source.name
          : "Upscale";
      void setUpscaleSource(targetId, assetId, sourceName);
      setPendingConnectionSourceId(null);
      setConnectionPreview(null);
      return;
    }

    if (target.type === "frame") {
      const assetId = videoAssetIdForNode(source);
      if (!assetId) {
        setGenerationError("O Frame aceita somente uma saída de vídeo.");
        return;
      }
      for (const edge of stateRef.current.edges.filter((edge) => edge.target === targetId)) {
        dispatch({ type: "removeEdge", id: edge.id });
      }
      dispatch({
        type: "addEdge",
        value: { id: crypto.randomUUID(), source: sourceId, target: targetId, role: "reference" },
      });
      const sourceName = "name" in source && typeof source.name === "string" ? source.name : "video";
      void fetch(`/api/library/${assetId}/content`, { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("frame_source_failed");
          const blob = await response.blob();
          const extension = blob.type.includes("webm") ? "webm" : "mp4";
          return processFrameVideo(targetId, new File([blob], `${sourceName}.${extension}`, { type: blob.type || "video/mp4" }));
        })
        .catch(() => setGenerationError("Não foi possível enviar esse vídeo para o Frame."));
      setPendingConnectionSourceId(null);
      setConnectionPreview(null);
      return;
    }

    if (stateRef.current.edges.some((edge) => edge.source === sourceId && edge.target === targetId)) {
      setPendingConnectionSourceId(null);
      setConnectionPreview(null);
      return;
    }
    const role = source.type === "dna" ? "identity" as const : "reference" as const;
    dispatch({
      type: "addEdge",
      value: {
        id: crypto.randomUUID(),
        source: sourceId,
        target: targetId,
        role,
      },
    });
    setPendingConnectionSourceId(null);
    setConnectionPreview(null);
  }

  function connectFrom(sourceId: string) {
    setPendingConnectionSourceId((current) => current === sourceId ? null : sourceId);
    setConnectionPreview(null);
  }

  function connectTo(targetId: string) {
    if (!pendingConnectionSourceId) return;
    addConnection(pendingConnectionSourceId, targetId);
  }

  function beginConnectionDrag(event: ReactPointerEvent<HTMLButtonElement>, sourceId: string) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setPendingConnectionSourceId(sourceId);
    const point = visibleNodePosition(undefined, { x: event.clientX, y: event.clientY });
    setConnectionPreview({ sourceId, x: point.x, y: point.y });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveConnectionDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!connectionPreview) return;
    event.preventDefault();
    event.stopPropagation();
    const point = visibleNodePosition(undefined, { x: event.clientX, y: event.clientY });
    setConnectionPreview((current) => current ? { ...current, x: point.x, y: point.y } : current);
  }

  function endConnectionDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!connectionPreview) return;
    event.preventDefault();
    event.stopPropagation();
    const sourceId = connectionPreview.sourceId;
    const element = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const input = element?.closest(".canvasPortIn") as HTMLElement | null;
    const targetId = input?.closest<HTMLElement>(".canvasNode[data-node-id]")?.dataset.nodeId;
    if (targetId) addConnection(sourceId, targetId);
    else {
      setPendingConnectionSourceId(sourceId);
      setConnectionPreview(null);
    }
  }

  function handleCanvasWheel(event: WheelEvent) {
    event.preventDefault();

    // Mac trackpad: two-finger scroll should pan the infinite canvas naturally.
    // Pinch gestures arrive as ctrl+wheel in Chromium/WebKit, so keep those for zoom.
    if (event.ctrlKey) {
      const current = stateRef.current.viewport;
      const rect = stageRef.current?.getBoundingClientRect();
      const nextZoom = Math.min(2, Math.max(.25, current.zoom * Math.exp(-event.deltaY * .0035)));
      if (!rect || Math.abs(nextZoom - current.zoom) < .0005) return;

      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const worldX = (localX - current.x) / current.zoom;
      const worldY = (localY - current.y) / current.zoom;
      const nextX = localX - worldX * nextZoom;
      const nextY = localY - worldY * nextZoom;

      stateRef.current = {
        ...stateRef.current,
        viewport: { x: nextX, y: nextY, zoom: nextZoom },
      };
      dispatch({ type: "zoom", value: nextZoom });
      dispatch({ type: "setViewport", x: nextX, y: nextY });
      return;
    }

    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? Math.max(320, window.innerHeight) : 1;
    const shiftX = (event.shiftKey && Math.abs(event.deltaX) < .01 ? event.deltaY : event.deltaX) * factor;
    const shiftY = (event.shiftKey && Math.abs(event.deltaX) < .01 ? 0 : event.deltaY) * factor;
    const current = wheelPanRef.current ?? {
      x: stateRef.current.viewport.x,
      y: stateRef.current.viewport.y,
    };
    wheelPanRef.current = {
      x: current.x - shiftX,
      y: current.y - shiftY,
    };

    if (wheelFrameRef.current !== null) return;
    wheelFrameRef.current = window.requestAnimationFrame(() => {
      wheelFrameRef.current = null;
      const pending = wheelPanRef.current;
      wheelPanRef.current = null;
      if (!pending) return;
      stateRef.current = {
        ...stateRef.current,
        viewport: { ...stateRef.current.viewport, x: pending.x, y: pending.y },
      };
      dispatch({ type: "setViewport", x: pending.x, y: pending.y });
    });
  }

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => handleCanvasWheel(event);
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  });

  function handleResourceDragStart(event: React.DragEvent<HTMLElement>, payload: Record<string, string>) {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-majustudio-resource", JSON.stringify(payload));
  }

  function handleCanvasDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    const raw = event.dataTransfer.getData("application/x-majustudio-resource");
    if (!raw) return;
    let payload: { type?: string; assetId?: string; kind?: "image" | "video" };
    try { payload = JSON.parse(raw) as { type?: string; assetId?: string; kind?: "image" | "video" }; }
    catch { return; }
    const position = visibleNodePosition(undefined, { x: event.clientX, y: event.clientY });
    if (payload.type === "dna") {
      addDna(position);
      return;
    }
    if (payload.type === "upload") {
      addUploadNode(position, false);
      return;
    }
    if (payload.type === "frame") {
      addFrameNode(position, false);
      return;
    }
    if (payload.type === "upscale") {
      addUpscaleNode(position, false);
      return;
    }
    if (payload.type === "tiktok") {
      addTikTokNode(position);
      return;
    }
    if (payload.type === "generation" && (payload.kind === "image" || payload.kind === "video")) {
      createDraftGenerationNode(payload.kind, position);
      return;
    }
    if (payload.type === "text") {
      addTextNode(position);
      return;
    }
    if (payload.type === "references") {
      addReferenceGroupNode(position);
      return;
    }
    if (payload.type === "asset" && payload.assetId) {
      const asset = assets.find((item) => item.id === payload.assetId);
      if (asset) addAsset(asset, position);
    }
  }


  function updateMentionMenu(target: "composer" | string, value: string, cursor: number | null) {
    const trigger = mentionTrigger(value, cursor ?? value.length);
    if (!trigger) {
      setMentionMenu((current) => current?.target === target ? null : current);
      return;
    }
    setMentionMenu({ target, ...trigger });
  }

  function mentionSuggestions(target: "composer" | string) {
    const query = mentionMenu?.target === target ? mentionMenu.query.trim().toLocaleLowerCase("pt-BR") : "";
    const incomingIds = target === "composer"
      ? new Set(composerMentionNodeIds)
      : new Set(state.edges.filter((edge) => edge.target === target).map((edge) => edge.source));
    return state.nodes
      .filter((node) => node.id !== target && isMentionableNode(node))
      .filter((node) => {
        if (!query) return true;
        return `${mentionNodeLabel(node)} ${mentionNodeKind(node)}`.toLocaleLowerCase("pt-BR").includes(query);
      })
      .sort((a, b) => Number(incomingIds.has(b.id)) - Number(incomingIds.has(a.id)))
      .slice(0, 12);
  }

  function addMentionEdge(source: WorkspaceNode, targetNodeId: string) {
    const current = stateRef.current;
    if (current.edges.some((edge) => edge.source === source.id && edge.target === targetNodeId)) return;
    dispatch({
      type: "addEdge",
      value: {
        id: crypto.randomUUID(),
        source: source.id,
        target: targetNodeId,
        role: source.type === "dna" ? "identity" : "reference",
      },
    });
  }

  function chooseMention(source: WorkspaceNode, target: "composer" | string, value: string) {
    if (!mentionMenu || mentionMenu.target !== target) return;
    const label = mentionNodeLabel(source).replace(/\s+/g, " ").trim();
    const next = `${value.slice(0, mentionMenu.start)}@${label} ${value.slice(mentionMenu.end)}`;
    if (target === "composer") {
      dispatch({ type: "prompt", value: next });
      setComposerMentionNodeIds((current) => current.includes(source.id) ? current : [...current, source.id]);
    } else {
      dispatch({ type: "patchGenerationNode", id: target, patch: { prompt: next } });
      addMentionEdge(source, target);
    }
    setMentionMenu(null);
  }

  function renderMentionMenu(target: "composer" | string, value: string) {
    if (!mentionMenu || mentionMenu.target !== target) return null;
    const suggestions = mentionSuggestions(target);
    return (
      <div className="canvasMentionMenu" role="listbox" aria-label="Mencionar node" onPointerDown={(event) => event.stopPropagation()}>
        <div className="canvasMentionMenuHead"><strong>Referenciar node</strong><small>Digite para buscar</small></div>
        {suggestions.length ? suggestions.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            role="option"
            className="canvasMentionOption"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => chooseMention(candidate, target, value)}
          >
            <span className="canvasMentionAt">@</span>
            <span><strong>{mentionNodeLabel(candidate)}</strong><small>{mentionNodeKind(candidate)}</small></span>
            {(target === "composer" ? composerMentionNodeIds.includes(candidate.id) : state.edges.some((edge) => edge.source === candidate.id && edge.target === target)) && <b>Conectado</b>}
          </button>
        )) : <div className="canvasMentionEmpty">Nenhum node encontrado</div>}
      </div>
    );
  }

  function createDraftGenerationNode(kind: "image" | "video", position = visibleNodePosition()) {
    const value: WorkspaceGenerationNode = {
      id: crypto.randomUUID(),
      type: "generation",
      x: position.x,
      y: position.y,
      prompt: "",
      generationKind: kind,
      status: "draft",
      jobIds: [],
      errorCode: null,
    };
    dispatch({ type: "addGenerationNode", value, edges: [] });
    setSelectedNodeId(value.id);
    setResourcesOpen(false);
  }

  function autoEdgesForGeneration(targetId: string, kind: "image" | "video") {
    const current = stateRef.current;
    const media = current.nodes.filter(isReusableMediaNode);
    const connectedMedia = kind === "image"
      ? media.filter((node) => node.mediaKind === "image")
      : [media.find((node) => node.mediaKind === "image")]
          .filter((node): node is WorkspaceAssetNode | WorkspaceResultNode | WorkspaceUploadNode | WorkspaceFrameNode | WorkspaceUpscaleNode => Boolean(node));

    return [
      ...connectedMedia.map((node): WorkspaceEdge => ({
        id: crypto.randomUUID(),
        source: node.id,
        target: targetId,
        role: "reference",
      })),
      ...current.nodes
        .filter((node) => node.type === "text" || node.type === "references")
        .map((node): WorkspaceEdge => ({
          id: crypto.randomUUID(),
          source: node.id,
          target: targetId,
          role: "reference",
        })),
      ...current.nodes
        .filter((node) => node.type === "dna")
        .slice(0, 1)
        .map((node): WorkspaceEdge => ({
          id: crypto.randomUUID(),
          source: node.id,
          target: targetId,
          role: "identity",
        })),
    ];
  }

  async function runDraftGeneration(node: WorkspaceGenerationNode) {
    if (node.status !== "draft" || generationSubmitting) return;
    const prompt = node.prompt.trim();
    if (!prompt) {
      setGenerationError("Escreva o prompt dentro do node antes de gerar.");
      return;
    }

    setGenerationSubmitting(true);
    setGenerationError("");
    const current = stateRef.current;
    const existingIncoming = current.edges.filter((edge) => edge.target === node.id);
    const addedEdges = existingIncoming.length ? [] : autoEdgesForGeneration(node.id, node.generationKind);
    const snapshot: WorkspaceSnapshot = {
      ...current,
      edges: [...current.edges, ...addedEdges],
    };

    try {
      const saved = await fetch(`/api/projects/${project.id}/workspace`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot }),
      });
      if (!saved.ok) throw new Error("workspace_save_failed");
      for (const edge of addedEdges) dispatch({ type: "addEdge", value: edge });

      const response = await fetch(`/api/projects/${project.id}/workspace-generations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceNodeId: node.id }),
      });
      const payload = await response.json() as { jobs?: Array<{ id: string }>; error?: string };
      if (!response.ok || !payload.jobs?.length) throw new Error(payload.error || "generation_start_failed");

      dispatch({
        type: "patchGenerationNode",
        id: node.id,
        patch: {
          jobIds: payload.jobs.map((job) => job.id),
          status: "queued",
          errorCode: null,
        },
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "generation_start_failed";
      dispatch({ type: "patchGenerationNode", id: node.id, patch: { status: "failed", errorCode: code } });
      setGenerationError("Não foi possível iniciar a geração deste node.");
    } finally {
      setGenerationSubmitting(false);
    }
  }

  async function startGeneration(options?: {
    prompt?: string;
    kind?: "image" | "video";
    inheritedFromNodeId?: string;
  }) {
    const prompt = (options?.prompt ?? state.prompt).trim();
    const kind = options?.kind ?? state.settings.mode;
    if (!hydrated || generationSubmitting || !prompt) return;
    setGenerationSubmitting(true);
    setGenerationError("");
    setSettingsOpen(false);
    setResourcesOpen(false);
    setModelMenuOpen(null);

    const generationId = crypto.randomUUID();
    const position = nextCanvasNodePosition(state.nodes.length, window.innerWidth);
    const generation: WorkspaceGenerationNode = {
      id: generationId,
      type: "generation",
      x: position.x,
      y: position.y,
      prompt,
      generationKind: kind,
      status: "queued",
      jobIds: [],
      errorCode: null,
    };

    const inheritedEdges = options?.inheritedFromNodeId
      ? state.edges
          .filter((edge) =>
            edge.target === options.inheritedFromNodeId &&
            (edge.role === "reference" || edge.role === "identity")
          )
          .map((edge): WorkspaceEdge => ({
            id: crypto.randomUUID(),
            source: edge.source,
            target: generationId,
            role: edge.role,
          }))
      : null;

    const mediaNodes = state.nodes.filter(isReusableMediaNode);
    const connectedMedia = kind === "image"
      ? mediaNodes.filter((node) => node.mediaKind === "image")
      : [mediaNodes.find((node) => node.mediaKind === "image")]
          .filter((node): node is WorkspaceAssetNode | WorkspaceResultNode | WorkspaceUploadNode | WorkspaceFrameNode | WorkspaceUpscaleNode => Boolean(node));

    const mentionedNodes = composerMentionNodeIds
      .map((id) => state.nodes.find((node) => node.id === id))
      .filter((node): node is WorkspaceNode => Boolean(node) && isMentionableNode(node!));
    const mentionedEdges: WorkspaceEdge[] = mentionedNodes.map((node) => ({
      id: crypto.randomUUID(),
      source: node.id,
      target: generationId,
      role: node.type === "dna" ? "identity" as const : "reference" as const,
    }));

    const edges: WorkspaceEdge[] = inheritedEdges ?? (mentionedEdges.length ? mentionedEdges : [
      ...connectedMedia.map((node) => ({
        id: crypto.randomUUID(),
        source: node.id,
        target: generationId,
        role: "reference" as const,
      })),
      ...state.nodes
        .filter((node) => node.type === "text" || node.type === "references")
        .map((node) => ({
          id: crypto.randomUUID(),
          source: node.id,
          target: generationId,
          role: "reference" as const,
        })),
      ...state.nodes
        .filter((node) => node.type === "dna")
        .slice(0, 1)
        .map((node) => ({
          id: crypto.randomUUID(),
          source: node.id,
          target: generationId,
          role: "identity" as const,
        })),
    ]);

    const requestSnapshot: WorkspaceSnapshot = {
      ...state,
      nodes: [...state.nodes, generation],
      edges: [...state.edges, ...edges],
    };

    try {
      const saved = await fetch(`/api/projects/${project.id}/workspace`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot: requestSnapshot }),
      });
      if (!saved.ok) throw new Error("workspace_save_failed");
      dispatch({ type: "addGenerationNode", value: generation, edges });

      const response = await fetch(`/api/projects/${project.id}/workspace-generations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceNodeId: generationId }),
      });
      const payload = await response.json() as { jobs?: Array<{ id: string }>; error?: string };
      if (!response.ok || !payload.jobs?.length) throw new Error(payload.error || "generation_start_failed");

      dispatch({
        type: "patchGenerationNode",
        id: generationId,
        patch: { jobIds: payload.jobs.map((job) => job.id), status: "queued", errorCode: null },
      });
      setComposerMentionNodeIds([]);
      setMentionMenu(null);
    } catch (error) {
      const code = error instanceof Error ? error.message : "generation_start_failed";
      dispatch({ type: "patchGenerationNode", id: generationId, patch: { status: "failed", errorCode: code } });
      setGenerationError(
        code === "image_provider_not_ready"
          ? "O provedor de imagem não está disponível em produção."
          : code === "video_provider_not_ready"
            ? "O provedor de vídeo não está disponível em produção."
            : code === "video_anchor_image_required"
              ? "Adicione uma imagem ou o DNA MAJU antes de gerar vídeo."
              : "Não foi possível iniciar a geração."
      );
    } finally {
      setGenerationSubmitting(false);
    }
  }

  async function retryGeneration(node: WorkspaceGenerationNode) {
    if (node.status !== "failed" || generationSubmitting) return;
    setGenerationSubmitting(true);
    setGenerationError("");
    setMentionMenu(null);

    const current = stateRef.current;
    const resetNodes = current.nodes.map((item) =>
      item.id === node.id && item.type === "generation"
        ? { ...item, status: "queued" as const, jobIds: [], errorCode: null }
        : item
    );
    const snapshot: WorkspaceSnapshot = { ...current, nodes: resetNodes };

    dispatch({
      type: "patchGenerationNode",
      id: node.id,
      patch: { status: "queued", jobIds: [], errorCode: null },
    });

    try {
      const saved = await fetch(`/api/projects/${project.id}/workspace`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot }),
      });
      if (!saved.ok) throw new Error("workspace_save_failed");

      const response = await fetch(`/api/projects/${project.id}/workspace-generations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceNodeId: node.id }),
      });
      const payload = await response.json() as {
        jobs?: Array<{ id: string; status?: WorkspaceGenerationNode["status"]; errorCode?: string | null }>;
        error?: string;
      };
      if (!response.ok || !payload.jobs?.length) throw new Error(payload.error || "generation_retry_failed");

      const failed = payload.jobs.find((job) => job.status === "failed");
      dispatch({
        type: "patchGenerationNode",
        id: node.id,
        patch: {
          jobIds: payload.jobs.map((job) => job.id),
          status: failed ? "failed" : "queued",
          errorCode: failed?.errorCode ?? null,
        },
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "generation_retry_failed";
      dispatch({
        type: "patchGenerationNode",
        id: node.id,
        patch: { status: "failed", jobIds: [], errorCode: code },
      });
      setGenerationError("Não foi possível repetir esta geração.");
    } finally {
      setGenerationSubmitting(false);
    }
  }

  async function cancelGeneration(node: WorkspaceGenerationNode) {
    if (!node.jobIds.length) return;
    setGenerationError("");
    const results = await Promise.allSettled(
      node.jobIds.map(async (jobId) => {
        const response = await fetch(`/api/generation-jobs/${jobId}/cancel`, { method: "POST" });
        if (!response.ok && response.status !== 409) throw new Error("cancel_failed");
      }),
    );
    if (results.some((result) => result.status === "rejected")) {
      setGenerationError("Não foi possível cancelar todos os jobs.");
      return;
    }
    dispatch({
      type: "patchGenerationNode",
      id: node.id,
      patch: { status: "running", errorCode: null },
    });
  }

  function beginNodeDrag(event: ReactPointerEvent<HTMLElement>, node: WorkspaceNode) {
    if (event.button !== 0) return;
    setSelectedNodeId(node.id);
    const target = event.target as HTMLElement;
    if (target.closest("button,video,input,textarea,select")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: node.id,
      startX: event.clientX,
      startY: event.clientY,
      nodeX: node.x,
      nodeY: node.y,
    };
  }

  function moveNode(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const zoom = stateRef.current.viewport.zoom || 1;
    pendingDragRef.current = {
      id: drag.id,
      x: snapWorldPixel(drag.nodeX + (event.clientX - drag.startX) / zoom, zoom),
      y: snapWorldPixel(drag.nodeY + (event.clientY - drag.startY) / zoom, zoom),
    };
    if (dragFrameRef.current !== null) return;
    dragFrameRef.current = window.requestAnimationFrame(() => {
      dragFrameRef.current = null;
      const pending = pendingDragRef.current;
      if (!pending) return;
      dispatch({ type: "moveNode", ...pending });
    });
  }

  function endNodeDrag() {
    dragRef.current = null;
  }

  function beginCanvasPan(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 && event.button !== 1) return;
    const target = event.target as HTMLElement;
    if (event.button === 0 && target.closest(".canvasNode")) return;
    setSelectedNodeId(null);
    setModelMenuOpen(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      viewportX: state.viewport.x,
      viewportY: state.viewport.y,
    };
  }

  function moveCanvas(event: ReactPointerEvent<HTMLElement>) {
    const pan = panRef.current;
    if (!pan) return;
    pendingPanRef.current = {
      x: snapScreenPixel(pan.viewportX + event.clientX - pan.startX),
      y: snapScreenPixel(pan.viewportY + event.clientY - pan.startY),
    };
    if (panFrameRef.current !== null) return;
    panFrameRef.current = window.requestAnimationFrame(() => {
      panFrameRef.current = null;
      const pending = pendingPanRef.current;
      if (!pending) return;
      dispatch({ type: "setViewport", ...pending });
    });
  }

  function endCanvasPan() {
    panRef.current = null;
  }

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const next: Record<string, NodeGeometry> = {};
      stage.querySelectorAll<HTMLElement>(".canvasNode[data-node-id]").forEach((element) => {
        const id = element.dataset.nodeId;
        if (!id) return;
        const input = element.querySelector<HTMLElement>(".canvasPortIn");
        const output = element.querySelector<HTMLElement>(".canvasPortOut");
        next[id] = {
          width: element.offsetWidth,
          height: element.offsetHeight,
          in: input ? {
            x: input.offsetLeft + input.offsetWidth / 2,
            y: input.offsetTop + input.offsetHeight / 2,
          } : undefined,
          out: output ? {
            x: output.offsetLeft + output.offsetWidth / 2,
            y: output.offsetTop + output.offsetHeight / 2,
          } : undefined,
        };
      });
      setNodeGeometries((current) => {
        if (JSON.stringify(current) === JSON.stringify(next)) return current;
        return next;
      });
    };
    update();
    const observer = new ResizeObserver(update);
    stage.querySelectorAll<HTMLElement>(".canvasNode[data-node-id]").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [state.nodes, expandedNodeId]);

  const animationResolutions = supportedAnimationResolutions(state.settings.video.model);
  const minAnimationDuration = state.settings.video.model.startsWith("seedance-") ? 4 : 3;
  const animationDurations = Array.from(
    { length: maxAnimationDuration(state.settings.video.model) - minAnimationDuration + 1 },
    (_, index) => minAnimationDuration + index,
  );

  const worldX = snapScreenPixel(state.viewport.x);
  const worldY = snapScreenPixel(state.viewport.y);
  const isNativeScale = Math.abs(state.viewport.zoom - 1) < 0.0001;
  const worldStyle = isNativeScale
    ? {
        left: worldX,
        top: worldY,
        right: -worldX,
        bottom: -worldY,
      }
    : {
        transform: `translate(${worldX}px, ${worldY}px) scale(${state.viewport.zoom})`,
      };

  return (
    <main className="canvasWorkspace" aria-label={`Canvas do projeto ${project.name}`}>
      <header className="canvasTopbar">
        <div className="canvasTopbarLeft">
          <button className="canvasRoundButton" type="button" onClick={onBack} aria-label="Voltar para projetos">←</button>
          <button className="canvasBrand" type="button" onClick={onBack}>MAJUSTUDIO</button>
        </div>
        <div className="canvasProjectTitle" title={project.name}>{project.name}</div>
        <div className="canvasTopbarRight">
          <span className={`canvasSaveStatus ${saveStatus}`}>
            {saveStatus === "saving" ? "Salvando…" : saveStatus === "error" ? "Erro ao salvar" : saveStatus === "saved" ? "Salvo" : ""}
          </span>
          <div className={`canvasCredits ${providerCreditsState}`} title={providerCreditsState === "ready" ? "Saldo real atualizado do provedor PoYo" : "Atualizando saldo real do provedor PoYo"}>
            <span>CRÉDITOS</span>
            <strong>{providerCreditsState === "ready" && providerCredits !== null ? formatCredits(providerCredits) : providerCreditsState === "loading" ? "…" : "—"}</strong>
          </div>
          <button
            className="canvasThemeToggle"
            type="button"
            onClick={onTheme}
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            aria-pressed={theme === "dark"}
          >{theme === "dark" ? "☾" : "☼"}</button>
          <div className="canvasZoom" aria-label="Controle de zoom">
            <button type="button" onClick={() => dispatch({ type: "zoom", value: state.viewport.zoom - .1 })}>−</button>
            <button type="button" onClick={() => dispatch({ type: "resetViewport" })}>{Math.round(state.viewport.zoom * 100)}%</button>
            <button type="button" onClick={() => dispatch({ type: "zoom", value: state.viewport.zoom + .1 })}>＋</button>
          </div>
        </div>
      </header>

      <section
        ref={stageRef}
        className="canvasStage"
        onPointerDown={beginCanvasPan}
        onPointerMove={moveCanvas}
        onPointerUp={endCanvasPan}
        onPointerCancel={endCanvasPan}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("application/x-majustudio-resource")) event.preventDefault();
        }}
        onDrop={handleCanvasDrop}
      >
        <div className="canvasWorld" style={worldStyle}>
          <div className="canvasGrid" aria-hidden="true" />
          <svg className="canvasEdges" aria-hidden="true">
            {state.edges.map((edge) => {
              const source = state.nodes.find((node) => node.id === edge.source);
              const target = state.nodes.find((node) => node.id === edge.target);
              if (!source || !target) return null;
              const from = nodeConnectionPoint(source, "out", nodeGeometries[source.id]);
              const to = nodeConnectionPoint(target, "in", nodeGeometries[target.id]);
              const bend = Math.max(34, Math.abs(to.x - from.x) * .42);
              return (
                <path
                  key={edge.id}
                  d={`M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`}
                  className={`canvasEdge ${edge.role}`}
                  fill="none"
                />
              );
            })}
            {connectionPreview && (() => {
              const source = state.nodes.find((node) => node.id === connectionPreview.sourceId);
              if (!source) return null;
              const from = nodeConnectionPoint(source, "out", nodeGeometries[source.id]);
              const to = { x: connectionPreview.x, y: connectionPreview.y };
              const bend = Math.max(34, Math.abs(to.x - from.x) * .42);
              return (
                <path
                  d={`M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`}
                  className="canvasEdge canvasEdgePreview"
                  fill="none"
                />
              );
            })()}
          </svg>

          {state.nodes.map((node) => {
            const isMediaNode = node.type === "asset" || node.type === "result" || (node.type === "upload" && Boolean(node.assetId && node.mediaKind)) || (node.type === "frame" && Boolean(node.frameAssetId)) || (node.type === "upscale" && Boolean(node.outputAssetId)) || (node.type === "tiktok" && Boolean(node.assetId));
            const canConnectOut = node.type === "asset" || node.type === "result" || node.type === "dna" || node.type === "text" || node.type === "references" || (node.type === "upload" && Boolean(node.assetId)) || (node.type === "frame" && Boolean(node.frameAssetId)) || (node.type === "upscale" && Boolean(node.outputAssetId)) || (node.type === "tiktok" && Boolean(node.assetId));
            return (
              <article
                key={node.id}
                data-node-id={node.id}
                className={`canvasNode canvasNode${node.type[0].toUpperCase() + node.type.slice(1)} ${selectedNodeId === node.id ? "selected" : ""} ${expandedNodeId === node.id ? "expanded" : ""}`}
                style={{ left: node.x, top: node.y }}
                onPointerDown={(event) => beginNodeDrag(event, node)}
                onPointerMove={moveNode}
                onPointerUp={endNodeDrag}
                onPointerCancel={endNodeDrag}
              >
                {node.type === "frame" && (
                  <div className="canvasFrameBody">
                    {node.status === "ready" && node.frameAssetId ? (
                      <>
                        <div
                          className="canvasNodeMedia canvasNodeMediaOpenable"
                          onDoubleClick={() => setMediaPreview({
                            src: `/api/library/${node.frameAssetId}/content`,
                            title: `${node.sourceName || "Frame"} · frame`,
                          })}
                        >
                          <img src={`/api/library/${node.frameAssetId}/content`} alt="" draggable={false} />
                        </div>
                        <div className="canvasFrameMeta">
                          <span>Frame escolhido</span>
                          <strong>{node.timestampSeconds == null ? "—" : `${node.timestampSeconds.toFixed(2)}s`}</strong>
                        </div>
                        <div className="canvasFrameActions canvasFrameActionsThree">
                          <button type="button" onClick={(event) => {
                            event.stopPropagation();
                            setMediaPreview({
                              src: `/api/library/${node.frameAssetId}/content`,
                              title: `${node.sourceName || "Frame"} · frame`,
                            });
                          }}>Ver maior</button>
                          <a href={`/api/library/${node.frameAssetId}/content`} download={`${node.sourceName || "frame"}-frame.jpg`} onPointerDown={(event) => event.stopPropagation()}>Baixar</a>
                          <button type="button" onClick={(event) => {
                            event.stopPropagation();
                            setFrameUploadTargetNodeId(node.id);
                            frameInputRef.current?.click();
                          }}>Trocar vídeo</button>
                        </div>
                      </>
                    ) : (
                      <button
                        className="canvasFrameDropzone"
                        type="button"
                        disabled={node.status === "analyzing"}
                        onClick={(event) => {
                          event.stopPropagation();
                          setFrameUploadTargetNodeId(node.id);
                          frameInputRef.current?.click();
                        }}
                      >
                        <b>{node.status === "analyzing" ? "…" : "＋"}</b>
                        <span>{node.status === "analyzing" ? "Analisando vídeo e escolhendo o melhor frame…" : node.status === "failed" ? "Tentar outro vídeo" : "Escolher vídeo"}</span>
                        <small>{node.status === "analyzing" ? "Isso pode levar alguns segundos" : "O frame escolhido será salvo na Biblioteca"}</small>
                      </button>
                    )}
                  </div>
                )}

                {(node.type === "generation" || node.type === "upscale" || node.type === "frame") && (
                  <button
                    className={`canvasPort canvasPortIn ${pendingConnectionSourceId ? "ready" : ""}`}
                    type="button"
                    aria-label="Conectar entrada"
                    onClick={(event) => {
                      event.stopPropagation();
                      connectTo(node.id);
                    }}
                  />
                )}
                {canConnectOut && (
                  <button
                    className={`canvasPort canvasPortOut ${pendingConnectionSourceId === node.id ? "active" : ""}`}
                    type="button"
                    aria-label="Iniciar conexão"
                    onClick={(event) => {
                      event.stopPropagation();
                      connectFrom(node.id);
                    }}
                    onPointerDown={(event) => beginConnectionDrag(event, node.id)}
                    onPointerMove={moveConnectionDrag}
                    onPointerUp={endConnectionDrag}
                    onPointerCancel={(event) => {
                      event.stopPropagation();
                      setConnectionPreview(null);
                    }}
                  />
                )}

                <div className="canvasNodeHead">
                  <span>
                    {node.type === "dna" ? "DNA"
                      : node.type === "asset" ? (node.mediaKind === "video" ? "VÍDEO" : "IMAGEM")
                      : node.type === "upload" ? "UPLOAD"
                      : node.type === "text" ? "TEXTO"
                      : node.type === "references" ? "VÁRIAS REFERÊNCIAS"
                      : node.type === "frame" ? "FRAME"
                      : node.type === "upscale" ? "UPSCALE"
                      : node.type === "tiktok" ? "TIKTOK"
                      : node.type === "generation" ? (node.generationKind === "video" ? "GERAÇÃO · VÍDEO" : "GERAÇÃO · IMAGEM")
                      : (node.mediaKind === "video" ? "RESULTADO · VÍDEO" : "RESULTADO · IMAGEM")}
                  </span>
                  <div className="canvasNodeHeadActions">
                    {isMediaNode && (
                      <button
                        type="button"
                        aria-label={expandedNodeId === node.id ? "Reduzir mídia" : "Ampliar mídia"}
                        onClick={(event) => {
                          event.stopPropagation();
                          setExpandedNodeId((current) => current === node.id ? null : node.id);
                        }}
                      >{expandedNodeId === node.id ? "↙" : "↗"}</button>
                    )}
                    {(node.type !== "generation" || !["queued", "running"].includes(node.status)) && (
                      <button type="button" aria-label="Remover node" onClick={(event) => {
                        event.stopPropagation();
                        dispatch({ type: "removeNode", id: node.id });
                        if (selectedNodeId === node.id) setSelectedNodeId(null);
                        if (expandedNodeId === node.id) setExpandedNodeId(null);
                        if (nodeModelMenuOpenId === node.id) setNodeModelMenuOpenId(null);
                      }}>×</button>
                    )}
                  </div>
                </div>

                {node.type === "asset" && (
                  <div className="canvasNodeMedia" onDoubleClick={() => setExpandedNodeId((current) => current === node.id ? null : node.id)}>
                    {node.mediaKind === "video"
                      ? <video src={`/api/library/${node.assetId}/content`} controls={expandedNodeId === node.id} muted={expandedNodeId !== node.id} preload="metadata" playsInline />
                      : <img src={`/api/library/${node.assetId}/content`} alt="" draggable={false} />}
                  </div>
                )}

                {node.type === "upload" && (
                  node.assetId && node.mediaKind ? (
                    <div className="canvasNodeMedia" onDoubleClick={() => setExpandedNodeId((current) => current === node.id ? null : node.id)}>
                      {node.mediaKind === "video"
                        ? <video src={`/api/library/${node.assetId}/content`} controls={expandedNodeId === node.id} muted={expandedNodeId !== node.id} preload="metadata" playsInline />
                        : <img src={`/api/library/${node.assetId}/content`} alt="" draggable={false} />}
                    </div>
                  ) : (
                    <button
                      className="canvasUploadDropzone"
                      type="button"
                      onClick={() => {
                        setUploadTargetNodeId(node.id);
                        uploadInputRef.current?.click();
                      }}
                    >
                      <b>＋</b>
                      <span>Escolher imagem ou vídeo</span>
                    </button>
                  )
                )}

                {node.type === "text" && (
                  <textarea
                    className="canvasTextNodeInput"
                    value={node.text}
                    maxLength={12000}
                    placeholder="Escreva uma instrução, descrição ou contexto…"
                    onChange={(event) => dispatch({ type: "patchTextNode", id: node.id, text: event.target.value })}
                  />
                )}

                {node.type === "references" && (
                  <div className="canvasReferencesBody">
                    <button
                      className="canvasReferenceAttachCard"
                      type="button"
                      disabled={node.memberNodeIds.length >= 10}
                      onClick={() => {
                        setUploadReferenceGroupId(node.id);
                        setUploadTargetNodeId(null);
                        uploadInputRef.current?.click();
                      }}
                    >
                      <b>＋</b>
                      <span>Anexar referências</span>
                      <small>{Math.min(node.memberNodeIds.length, 10)}/10</small>
                    </button>
                  </div>
                )}

                {node.type === "dna" && (
                  <div className="canvasNodeMedia canvasNodeDnaMedia">
                    {node.identityBoardAssetId
                      ? <img src={`/api/library/${node.identityBoardAssetId}/content`} alt="" draggable={false} />
                      : <span>◎</span>}
                  </div>
                )}

                {node.type === "upscale" && (
                  <div className="canvasUpscaleBody" onPointerDown={(event) => event.stopPropagation()}>
                    {node.sourceAssetId ? (
                      <>
                        <div
                          className="canvasNodeMedia canvasNodeMediaOpenable"
                          onDoubleClick={() => setMediaPreview({
                            src: `/api/library/${node.outputAssetId ?? node.sourceAssetId}/content`,
                            title: node.outputAssetId ? `${node.name} · Upscale ${node.scale}x` : node.name,
                          })}
                        >
                          <img src={`/api/library/${node.outputAssetId ?? node.sourceAssetId}/content`} alt="" draggable={false} />
                        </div>
                        <div className="canvasUpscaleInfo">
                          <span>Modo</span><strong>Natural</strong>
                        </div>
                        <div className="canvasUpscaleScale">
                          <span>Escala</span>
                          <div>
                            {([2, 4] as const).map((scale) => (
                              <button
                                key={scale}
                                type="button"
                                className={node.scale === scale ? "active" : ""}
                                disabled={node.status === "processing"}
                                onClick={() => dispatch({
                                  type: "patchUpscaleNode",
                                  id: node.id,
                                  patch: { scale, outputAssetId: null, outputWidth: null, outputHeight: null, status: "ready" },
                                })}
                              >{scale}x</button>
                            ))}
                          </div>
                        </div>
                        <div className="canvasUpscaleDimensions">
                          <span>{node.sourceWidth && node.sourceHeight ? `${node.sourceWidth} × ${node.sourceHeight}` : "Original"}</span>
                          <b>→</b>
                          <span>{node.outputWidth && node.outputHeight ? `${node.outputWidth} × ${node.outputHeight}` : `${node.scale}x`}</span>
                        </div>
                        {node.status === "done" && node.outputAssetId ? (
                          <div className="canvasUpscaleActions canvasUpscaleActionsThree">
                            <button type="button" onClick={() => setMediaPreview({
                              src: `/api/library/${node.outputAssetId}/content`,
                              title: `${node.name} · Upscale ${node.scale}x`,
                            })}>Ver maior</button>
                            <a
                              href={`/api/library/${node.outputAssetId}/content`}
                              download={`${node.name || "imagem"}-upscale-${node.scale}x.jpg`}
                              onPointerDown={(event) => event.stopPropagation()}
                            >Baixar</a>
                            <button type="button" onClick={() => void runUpscale({ ...node, outputAssetId: null, status: "ready" })}>Refazer</button>
                          </div>
                        ) : (
                          <button
                            className="canvasUpscaleRun"
                            type="button"
                            disabled={node.status === "processing"}
                            onClick={() => void runUpscale(node)}
                          >{node.status === "processing" ? "Fazendo upscale…" : node.status === "failed" ? "Tentar novamente" : "Fazer upscale"}</button>
                        )}
                        <div className="canvasUpscaleFoot"><span>Upscale local</span><strong>0 créditos</strong></div>
                      </>
                    ) : (
                      <button
                        className="canvasUpscaleDropzone"
                        type="button"
                        onClick={() => {
                          setUpscaleUploadTargetNodeId(node.id);
                          upscaleInputRef.current?.click();
                        }}
                      >
                        <b>＋</b>
                        <span>Escolher imagem</span>
                        <small>Ou conecte uma saída de imagem neste node</small>
                      </button>
                    )}
                  </div>
                )}

                {node.type === "tiktok" && (
                  <div className="canvasTikTokBody" onPointerDown={(event) => event.stopPropagation()}>
                    {node.status === "ready" && node.assetId ? (
                      <>
                        <div className="canvasNodeMedia canvasTikTokMedia">
                          <video src={`/api/library/${node.assetId}/content`} controls preload="metadata" playsInline />
                        </div>
                        <div className="canvasTikTokMeta">
                          <span>{node.width && node.height ? `${node.width} × ${node.height}` : "TikTok"}</span>
                          <strong>{node.audioMode === "with_audio" ? "Com áudio" : "Sem áudio"}</strong>
                        </div>
                        <div className="canvasTikTokActions">
                          <a href={`/api/library/${node.assetId}/content`} download onPointerDown={(event) => event.stopPropagation()}>Baixar</a>
                          <button type="button" onClick={() => dispatch({ type: "patchTikTokNode", id: node.id, patch: { assetId: null, status: "empty" } })}>Novo link</button>
                        </div>
                        <div className="canvasTikTokFoot"><span>Sem marca d’água</span><strong>Biblioteca</strong></div>
                      </>
                    ) : (
                      <>
                        <label className="canvasTikTokUrl">
                          <span>Link do vídeo</span>
                          <input
                            value={node.url}
                            placeholder="https://www.tiktok.com/@.../video/..."
                            autoCapitalize="none"
                            autoCorrect="off"
                            inputMode="url"
                            disabled={node.status === "resolving" || node.status === "processing"}
                            onChange={(event) => dispatch({ type: "patchTikTokNode", id: node.id, patch: { url: event.target.value, status: "empty" } })}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") void runTikTokDownload(node);
                            }}
                          />
                        </label>
                        <div className="canvasTikTokAudio">
                          <span>Áudio</span>
                          <div>
                            <button
                              type="button"
                              className={node.audioMode === "with_audio" ? "active" : ""}
                              disabled={node.status === "resolving" || node.status === "processing"}
                              onClick={() => dispatch({ type: "patchTikTokNode", id: node.id, patch: { audioMode: "with_audio" } })}
                            >Com áudio</button>
                            <button
                              type="button"
                              className={node.audioMode === "without_audio" ? "active" : ""}
                              disabled={node.status === "resolving" || node.status === "processing"}
                              onClick={() => dispatch({ type: "patchTikTokNode", id: node.id, patch: { audioMode: "without_audio" } })}
                            >Sem áudio</button>
                          </div>
                        </div>
                        <div className="canvasTikTokQuality"><span>Qualidade</span><strong>Máxima disponível</strong></div>
                        <button
                          className="canvasTikTokRun"
                          type="button"
                          disabled={!node.url.trim() || node.status === "resolving" || node.status === "processing"}
                          onClick={() => void runTikTokDownload(node)}
                        >
                          {node.status === "resolving"
                            ? "Buscando vídeo…"
                            : node.status === "processing"
                              ? "Removendo áudio…"
                              : node.status === "failed"
                                ? "Tentar novamente"
                                : "Baixar vídeo"}
                        </button>
                        <small className="canvasTikTokHint">
                          {node.audioMode === "without_audio"
                            ? "Sem áudio é processado localmente e pode levar a duração do vídeo."
                            : "O vídeo será salvo direto na Biblioteca."}
                        </small>
                      </>
                    )}
                  </div>
                )}

                {node.type === "generation" && (
                  <div className="canvasGenerationBody">
                    {node.status === "draft" ? (
                      <>
                        <div className="canvasMentionInputWrap">
                          <textarea
                            className="canvasDraftPrompt"
                            value={node.prompt}
                            placeholder={node.generationKind === "video" ? "Descreva o vídeo… use @ para referenciar nodes" : "Descreva a imagem… use @ para referenciar nodes"}
                            maxLength={12000}
                            onChange={(event) => {
                              dispatch({
                                type: "patchGenerationNode",
                                id: node.id,
                                patch: { prompt: event.target.value },
                              });
                              updateMentionMenu(node.id, event.target.value, event.target.selectionStart);
                            }}
                            onClick={(event) => updateMentionMenu(node.id, event.currentTarget.value, event.currentTarget.selectionStart)}
                            onKeyUp={(event) => {
                              if (event.key === "Escape") {
                                setMentionMenu(null);
                                return;
                              }
                              updateMentionMenu(node.id, event.currentTarget.value, event.currentTarget.selectionStart);
                            }}
                            onBlur={() => window.setTimeout(() => setMentionMenu((current) => current?.target === node.id ? null : current), 120)}
                          />
                          {renderMentionMenu(node.id, node.prompt)}
                        </div>
                        <div className="canvasNodeApprovedControls" onPointerDown={(event) => event.stopPropagation()}>
                          {node.generationKind === "image" ? (
                            <>
                              <div className="canvasNodeInlineModel">
                                <span>Modelo</span>
                                <div className="canvasNodeModelSelect">
                                  <button
                                    className="canvasNodeModelSelectButton"
                                    type="button"
                                    aria-expanded={nodeModelMenuOpenId === node.id}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setNodeModelMenuOpenId((current) => current === node.id ? null : node.id);
                                    }}
                                  >
                                    <span>{imageModelLabel(state.settings.image.model)}</span>
                                    <svg viewBox="0 0 12 12" aria-hidden="true">
                                      <path d="M2.25 4.25 6 8l3.75-3.75" />
                                    </svg>
                                  </button>
                                  {nodeModelMenuOpenId === node.id && (
                                    <div className="canvasNodeModelMenu" onPointerDown={(event) => event.stopPropagation()}>
                                      {IMAGE_MODELS.map((model) => (
                                        <button
                                          key={model}
                                          type="button"
                                          className={state.settings.image.model === model ? "active" : ""}
                                          onClick={() => {
                                            dispatch({ type: "imageModel", value: model });
                                            setNodeModelMenuOpenId(null);
                                          }}
                                        >
                                          <span>{imageModelLabel(model)}</span>
                                          {state.settings.image.model === model && <small>Atual</small>}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Qualidade</span>
                                <div className="canvasNodeInlineSegments canvasNodeInlineQuality">
                                  {IMAGE_RESOLUTIONS.map((resolution) => (
                                    <button key={resolution} type="button" className={state.settings.resolution === resolution ? "active" : ""} onClick={() => dispatch({ type: "resolution", value: resolution })}>{resolution}</button>
                                  ))}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Formato</span>
                                <div className="canvasNodeInlineSegments canvasNodeInlineFormat">
                                  <button type="button" className={state.settings.ratio === "9:16" ? "active" : ""} onClick={() => dispatch({ type: "ratio", value: "9:16" })}>Story · 9:16</button>
                                  <button type="button" className={state.settings.ratio === "4:5" ? "active" : ""} onClick={() => dispatch({ type: "ratio", value: "4:5" })}>Feed · 4:5</button>
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Quantidade</span>
                                <div className="canvasNodeInlineSegments canvasNodeInlineQuantity">
                                  {([1, 2, 3, 4] as const).map((quantity) => (
                                    <button key={quantity} type="button" className={state.settings.quantity === quantity ? "active" : ""} onClick={() => dispatch({ type: "quantity", value: quantity })}>{quantity}</button>
                                  ))}
                                </div>
                              </div>
                            </>
                          ) : generationHasVideoSource(node.id) ? (
                            <>
                              <div className="canvasNodeInlineModel">
                                <span>Modelo</span>
                                <button className="canvasNodeModelSelectButton" type="button" disabled>
                                  <span>Kling 3.0 · Motion Control</span>
                                </button>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Resolução</span>
                                <div className="canvasNodeInlineSegments">
                                  {MOTION_VIDEO_RESOLUTIONS.map((resolution) => (
                                    <button key={resolution} type="button" className={state.settings.video.motionResolution === resolution ? "active" : ""} onClick={() => dispatch({ type: "motionResolution", value: resolution })}>
                                      {resolution}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Orientação</span>
                                <div className="canvasNodeInlineSegments">
                                  {MOTION_CHARACTER_ORIENTATIONS.map((orientation) => (
                                    <button key={orientation} type="button" className={state.settings.video.characterOrientation === orientation ? "active" : ""} onClick={() => dispatch({ type: "motionOrientation", value: orientation })}>
                                      {orientation === "image" ? "Imagem" : "Vídeo"}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Quantidade</span>
                                <div className="canvasNodeInlineSegments canvasNodeInlineQuantity">
                                  {([1, 2, 3, 4] as const).map((quantity) => (
                                    <button key={quantity} type="button" className={state.settings.quantity === quantity ? "active" : ""} onClick={() => dispatch({ type: "quantity", value: quantity })}>{quantity}</button>
                                  ))}
                                </div>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="canvasNodeInlineModel">
                                <span>Modelo</span>
                                <div className="canvasNodeModelSelect">
                                  <button
                                    className="canvasNodeModelSelectButton"
                                    type="button"
                                    aria-expanded={nodeModelMenuOpenId === node.id}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setNodeModelMenuOpenId((current) => current === node.id ? null : node.id);
                                    }}
                                  >
                                    <span>{imageAnimationModelLabel(state.settings.video.model)}</span>
                                    <svg viewBox="0 0 12 12" aria-hidden="true">
                                      <path d="M2.25 4.25 6 8l3.75-3.75" />
                                    </svg>
                                  </button>
                                  {nodeModelMenuOpenId === node.id && (
                                    <div className="canvasNodeModelMenu" onPointerDown={(event) => event.stopPropagation()}>
                                      {IMAGE_ANIMATION_MODELS.map((model) => (
                                        <button
                                          key={model}
                                          type="button"
                                          className={state.settings.video.model === model ? "active" : ""}
                                          onClick={() => {
                                            dispatch({ type: "videoModel", value: model });
                                            setNodeModelMenuOpenId(null);
                                          }}
                                        >
                                          <span>{imageAnimationModelLabel(model)}</span>
                                          {state.settings.video.model === model && <small>Atual</small>}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Resolução</span>
                                <div className="canvasNodeInlineSegments">
                                  {animationResolutions.map((resolution) => (
                                    <button key={resolution} type="button" className={state.settings.video.resolution === resolution ? "active" : ""} onClick={() => dispatch({ type: "videoResolution", value: resolution })}>{resolution}</button>
                                  ))}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Duração</span>
                                <div className="canvasNodeInlineSegments canvasNodeInlineDuration">
                                  {animationDurations.slice(0, 6).map((duration) => (
                                    <button key={duration} type="button" className={state.settings.video.durationSeconds === duration ? "active" : ""} onClick={() => dispatch({ type: "videoDuration", value: duration })}>{duration}s</button>
                                  ))}
                                </div>
                              </div>
                              <div className="canvasNodeInlineRow">
                                <span>Quantidade</span>
                                <div className="canvasNodeInlineSegments canvasNodeInlineQuantity">
                                  {([1, 2, 3, 4] as const).map((quantity) => (
                                    <button key={quantity} type="button" className={state.settings.quantity === quantity ? "active" : ""} onClick={() => dispatch({ type: "quantity", value: quantity })}>{quantity}</button>
                                  ))}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                        <button
                          className="canvasDraftGenerate"
                          type="button"
                          disabled={!node.prompt.trim() || generationSubmitting}
                          onClick={() => void runDraftGeneration(node)}
                        >{generationSubmitting ? "Iniciando…" : node.generationKind === "video" ? "Gerar vídeo" : state.settings.quantity > 1 ? "Gerar imagens" : "Gerar imagem"}</button>
                        {(() => {
                          const cost = generationCost(node.generationKind, node.id);
                          return (
                            <div className="canvasNodeCost">
                              <div>
                                <span>Custo estimado</span>
                                <strong>{cost.total == null ? "—" : `${formatCredits(cost.total)} créditos`}</strong>
                              </div>
                              <div>
                                <strong>{state.settings.quantity} {state.settings.quantity === 1 ? "saída" : "saídas"}</strong>
                                <small>{cost.perOutput == null ? cost.message : `${formatCredits(cost.perOutput)} créditos cada`}</small>
                              </div>
                            </div>
                          );
                        })()}
                      </>
                    ) : (
                      <>
                        <p>{node.prompt}</p>
                        <span className={`canvasGenerationStatus ${node.status}`}>{generationLabel(node.status)}</span>
                        {(node.status === "queued" || node.status === "running") && node.jobIds.length > 0 && (
                          <button className="canvasGenerationCancel" type="button" onClick={() => void cancelGeneration(node)}>Cancelar</button>
                        )}
                        {node.status === "failed" && (
                          <button
                            className="canvasGenerationRetry"
                            type="button"
                            disabled={generationSubmitting}
                            onClick={() => void retryGeneration(node)}
                          >{generationSubmitting ? "Tentando…" : "Tentar novamente"}</button>
                        )}
                        {node.errorCode && <small className="canvasGenerationErrorDetail" title={node.errorCode}>{node.errorCode}</small>}
                      </>
                    )}
                  </div>
                )}

                {node.type === "result" && (
                  <div className="canvasNodeMedia" onDoubleClick={() => setExpandedNodeId((current) => current === node.id ? null : node.id)}>
                    {node.mediaKind === "video"
                      ? <video src={`/api/generation-results/${node.resultId}/media`} controls preload="metadata" playsInline />
                      : <img src={`/api/generation-results/${node.resultId}/media`} alt="" draggable={false} />}
                  </div>
                )}

                {node.type !== "generation" && node.type !== "upscale" && node.type !== "tiktok" && (
                  <div className="canvasNodeLabel">
                    <strong>
                      {node.type === "dna" ? node.name
                        : node.type === "text" ? "Texto"
                        : node.type === "references" ? node.name
                        : node.type === "frame" ? node.sourceName
                        : node.type === "upload" ? node.name
                        : node.name}
                    </strong>
                    <small>
                      {node.type === "dna" ? "Identidade canônica"
                        : node.type === "asset" ? (node.mediaKind === "video" ? "Vídeo · Biblioteca" : "Imagem · Biblioteca")
                        : node.type === "upload" ? (node.assetId ? "Upload conectado à Biblioteca" : "Aguardando arquivo")
                        : node.type === "text" ? "Contexto textual"
                        : node.type === "references" ? "Grupo de referências"
                        : node.type === "frame" ? (node.status === "ready" ? "Frame salvo na Biblioteca" : "Extrair frame de vídeo")
                        : node.mediaKind === "video" && node.durationSeconds
                          ? `Vídeo · ${node.durationSeconds}s · salvo na Biblioteca`
                          : "Resultado salvo na Biblioteca"}
                    </small>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {state.nodes.length === 0 && (
          <div className="canvasEmptyState">
            <span className="canvasEmptyDot" />
            <strong>Canvas pronto.</strong>
            <small>Adicione um node pelo + ou arraste um node para o Canvas.</small>
          </div>
        )}
      </section>

      {mediaPreview && (
        <div
          className="canvasMediaPreviewBackdrop"
          role="presentation"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setMediaPreview(null);
          }}
        >
          <section className="canvasMediaPreview" role="dialog" aria-modal="true" aria-label={mediaPreview.title}>
            <header>
              <strong>{mediaPreview.title}</strong>
              <button type="button" aria-label="Fechar visualização" onClick={() => setMediaPreview(null)}>×</button>
            </header>
            <div className="canvasMediaPreviewBody">
              <img src={mediaPreview.src} alt="" draggable={false} />
            </div>
          </section>
        </div>
      )}

      <section className="canvasComposer" aria-label="Criação">
        <div className="canvasPromptRow">
          <div className="canvasResourceWrap">
            <button
              className={`canvasAddButton ${resourcesOpen ? "active" : ""}`}
              type="button"
              aria-expanded={resourcesOpen}
              onClick={() => {
                setResourcesOpen((value) => !value);
                setSettingsOpen(false);
                setModelMenuOpen(null);
              }}
            >＋</button>

            {resourcesOpen && (
              <div className="canvasResourcePanel" role="dialog">
                <div className="canvasResourcePanelHead">
                  <strong>Adicionar node</strong>
                  <button className="canvasResourceClose" type="button" onClick={() => setResourcesOpen(false)}>×</button>
                </div>
                <div className="canvasNodePalette">
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "upload" })} onClick={() => addUploadNode()}><b>＋</b><span><strong>Upload</strong><small>Imagem ou vídeo do computador</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "frame" })} onClick={() => addFrameNode()}><b>▤</b><span><strong>Frame</strong><small>Encontra e salva o melhor frame de um vídeo</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "upscale" })} onClick={() => addUpscaleNode()}><b>↗</b><span><strong>Upscale</strong><small>Aumenta imagem em 2x ou 4x sem efeito artificial</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "tiktok" })} onClick={() => addTikTokNode()}><b>♪</b><span><strong>TikTok</strong><small>Baixa vídeo sem marca d’água, com ou sem áudio</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "generation", kind: "image" })} onClick={() => createDraftGenerationNode("image")}><b>▧</b><span><strong>Imagem</strong><small>Node de geração de imagem</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "generation", kind: "video" })} onClick={() => createDraftGenerationNode("video")}><b>▶</b><span><strong>Vídeo</strong><small>Node de geração de vídeo</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "text" })} onClick={() => addTextNode()}><b>T</b><span><strong>Texto</strong><small>Contexto e instruções conectáveis</small></span></button>
                  <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "references" })} onClick={() => addReferenceGroupNode()}><b>▦</b><span><strong>Várias Referências</strong><small>Até 10 imagens ou vídeos</small></span></button>
                  {dna && (
                    <button type="button" draggable onDragStart={(event) => handleResourceDragStart(event, { type: "dna" })} onClick={() => addDna()}><b>◎</b><span><strong>DNA MAJU</strong><small>Identidade canônica</small></span></button>
                  )}
                </div>
              </div>
            )}

            <input
              ref={upscaleInputRef}
              className="canvasHiddenFileInput"
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                const targetId = upscaleUploadTargetNodeId;
                event.target.value = "";
                setUpscaleUploadTargetNodeId(null);
                if (!file || !targetId) return;
                void uploadUpscaleSource(targetId, file);
              }}
            />

            <input
              ref={frameInputRef}
              className="canvasHiddenFileInput"
              type="file"
              accept="video/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                const targetId = frameUploadTargetNodeId;
                event.target.value = "";
                setFrameUploadTargetNodeId(null);
                if (!file || !targetId) return;
                void processFrameVideo(targetId, file);
              }}
            />

            <input
              ref={uploadInputRef}
              className="canvasHiddenFileInput"
              type="file"
              accept="image/*,video/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                const targetId = uploadTargetNodeId;
                const referenceGroupId = uploadReferenceGroupId;
                event.target.value = "";
                setUploadTargetNodeId(null);
                setUploadReferenceGroupId(null);
                if (!file) return;
                if (targetId) {
                  void uploadFileIntoNode(targetId, file).catch(() => setGenerationError("Não foi possível enviar o arquivo."));
                  return;
                }
                if (referenceGroupId) {
                  const group = stateRef.current.nodes.find((item) => item.id === referenceGroupId && item.type === "references");
                  if (!group || group.type !== "references" || group.memberNodeIds.length >= 10) return;
                  const id = crypto.randomUUID();
                  const position = visibleNodePosition();
                  dispatch({
                    type: "addUploadNode",
                    value: {
                      id,
                      type: "upload",
                      x: position.x,
                      y: position.y,
                      assetId: null,
                      name: file.name.replace(/\.[^.]+$/, ""),
                      mediaKind: null,
                      durationSeconds: null,
                    },
                  });
                  dispatch({
                    type: "patchReferenceGroupNode",
                    id: referenceGroupId,
                    memberNodeIds: [...group.memberNodeIds, id].slice(0, 10),
                  });
                  void uploadFileIntoNode(id, file).catch(() => setGenerationError("Não foi possível anexar a referência."));
                }
              }}
            />
          </div>

          <div className="canvasMentionInputWrap canvasComposerMentionWrap">
            <textarea
              value={state.prompt}
              onChange={(event) => {
                dispatch({ type: "prompt", value: event.target.value });
                updateMentionMenu("composer", event.target.value, event.target.selectionStart);
              }}
              onClick={(event) => updateMentionMenu("composer", event.currentTarget.value, event.currentTarget.selectionStart)}
              onKeyUp={(event) => {
                if (event.key === "Escape") {
                  setMentionMenu(null);
                  return;
                }
                updateMentionMenu("composer", event.currentTarget.value, event.currentTarget.selectionStart);
              }}
              onBlur={() => window.setTimeout(() => setMentionMenu((current) => current?.target === "composer" ? null : current), 120)}
              placeholder="O que você quer criar? Use @ para referenciar nodes"
              rows={1}
            />
            {renderMentionMenu("composer", state.prompt)}
          </div>

          <button
            className="canvasSendButton"
            type="button"
            disabled={!hydrated || generationSubmitting || !state.prompt.trim()}
            aria-label={state.settings.mode === "video" ? "Gerar vídeo" : "Gerar imagem"}
            onClick={() => void startGeneration()}
          >{generationSubmitting ? "…" : "↑"}</button>
        </div>

        {generationError && <div className="canvasGenerationError">{generationError}</div>}

        <div className="canvasComposerFooter">
          <div className="canvasModeSwitch">
            <button className={state.settings.mode === "image" ? "active" : ""} type="button" onClick={() => dispatch({ type: "mode", value: "image" })}>Imagem</button>
            <button className={state.settings.mode === "video" ? "active" : ""} type="button" onClick={() => dispatch({ type: "mode", value: "video" })}>Vídeo</button>
          </div>

          <div className="canvasSettingsWrap">
            <button
              className={`canvasSettingsSummary ${settingsOpen ? "active" : ""}`}
              type="button"
              aria-expanded={settingsOpen}
              onClick={() => {
                setSettingsOpen((value) => !value);
                setResourcesOpen(false);
                setModelMenuOpen(null);
              }}
            >
              {canvasSettingsSummary(state.settings, hasVideoSource)}
              <span>⌄</span>
            </button>

            {settingsOpen && (
              <div className="canvasSettingsPopover" role="dialog">
                <div className="canvasSettingsHead">
                  <strong>{state.settings.mode === "image" ? "Imagem" : hasVideoSource ? "Replicar movimento" : "Animar imagem"}</strong>
                  <button type="button" onClick={() => { setSettingsOpen(false); setModelMenuOpen(null); }}>×</button>
                </div>

                {state.settings.mode === "image" ? (
                  <>
                    <div className="canvasSettingGroup">
                      <span>Modelo</span>
                      <div className="canvasModelSelect">
                        <button type="button" className="canvasModelButton" onClick={() => setModelMenuOpen(modelMenuOpen === "image" ? null : "image")}>
                          <span>{imageModelLabel(state.settings.image.model)}</span><b>⌄</b>
                        </button>
                        {modelMenuOpen === "image" && (
                          <div className="canvasModelMenu">
                            {IMAGE_MODELS.map((model) => (
                              <button key={model} type="button" className={state.settings.image.model === model ? "active" : ""} onClick={() => {
                                dispatch({ type: "imageModel", value: model });
                                if (!imageModelSupportsResolution(model, state.settings.resolution)) {
                                  dispatch({ type: "resolution", value: "2K" });
                                }
                                if (!imageModelSupportsAutoRatio(model) && state.settings.ratio === "auto") {
                                  dispatch({ type: "ratio", value: "1:1" });
                                }
                                setModelMenuOpen(null);
                              }}>{imageModelLabel(model)}</button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {imageModelSupportsQuality(state.settings.image.model) && (
                      <div className="canvasSettingGroup">
                        <span>Qualidade</span>
                        <div className="canvasSegmented canvasSegmentedThree">
                          {IMAGE_QUALITIES.map((quality) => (
                            <button key={quality} className={state.settings.image.quality === quality ? "active" : ""} type="button" onClick={() => dispatch({ type: "imageQuality", value: quality })}>
                              {quality === "xhigh" ? "XHigh" : quality === "max" ? "Max" : quality[0].toUpperCase() + quality.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="canvasSettingGroup">
                      <span>Proporção</span>
                      <div className="canvasRatioGrid">
                        {IMAGE_ASPECT_RATIOS.map((ratio) => {
                          const glyph = ratioGlyph(ratio);
                          return (
                            <button
                              key={ratio}
                              className={state.settings.ratio === ratio ? "active" : ""}
                              type="button"
                              disabled={ratio === "auto" && !imageModelSupportsAutoRatio(state.settings.image.model)}
                              onClick={() => dispatch({ type: "ratio", value: ratio })}
                            >
                              <i style={{ width: glyph.width, height: glyph.height }} />
                              <b>{ratio}</b>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="canvasSettingGroup">
                      <span>Resolução</span>
                      <div className="canvasSegmented canvasSegmentedThree">
                        {IMAGE_RESOLUTIONS.map((resolution) => (
                          <button
                            key={resolution}
                            className={state.settings.resolution === resolution ? "active" : ""}
                            type="button"
                            disabled={!imageModelSupportsResolution(state.settings.image.model, resolution)}
                            onClick={() => dispatch({ type: "resolution", value: resolution })}
                          >{resolution}</button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : hasVideoSource ? (
                  <>
                    <div className="canvasSettingGroup">
                      <span>Modelo</span>
                      <button className="canvasModelButton fixed" type="button" disabled><span>Kling 3.0 · Motion Control</span></button>
                    </div>
                    <div className="canvasSettingGroup">
                      <span>Resolução</span>
                      <div className="canvasSegmented canvasSegmentedTwo">
                        {MOTION_VIDEO_RESOLUTIONS.map((resolution) => (
                          <button key={resolution} className={state.settings.video.motionResolution === resolution ? "active" : ""} type="button" onClick={() => dispatch({ type: "motionResolution", value: resolution })}>
                            <span>{resolution}</span>
                            <small>{motionCreditsPerSecond(resolution)} cr/s</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="canvasSettingGroup">
                      <span>Orientação</span>
                      <div className="canvasSegmented canvasSegmentedTwo">
                        {MOTION_CHARACTER_ORIENTATIONS.map((orientation) => (
                          <button key={orientation} className={state.settings.video.characterOrientation === orientation ? "active" : ""} type="button" onClick={() => dispatch({ type: "motionOrientation", value: orientation })}>
                            {orientation === "image" ? "Seguir imagem" : "Seguir vídeo"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="canvasSettingGroup">
                      <span>Modelo</span>
                      <div className="canvasModelSelect">
                        <button type="button" className="canvasModelButton" onClick={() => setModelMenuOpen(modelMenuOpen === "video" ? null : "video")}>
                          <span>{imageAnimationModelLabel(state.settings.video.model)}</span><b>⌄</b>
                        </button>
                        {modelMenuOpen === "video" && (
                          <div className="canvasModelMenu">
                            {IMAGE_ANIMATION_MODELS.map((model) => (
                              <button key={model} type="button" className={state.settings.video.model === model ? "active" : ""} onClick={() => {
                                dispatch({ type: "videoModel", value: model as ImageAnimationModel });
                                setModelMenuOpen(null);
                              }}>{imageAnimationModelLabel(model)}</button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="canvasSettingGroup">
                      <span>Resolução</span>
                      <div className="canvasSegmented canvasSegmentedThree">
                        {animationResolutions.map((resolution) => (
                          <button key={resolution} className={state.settings.video.resolution === resolution ? "active" : ""} type="button" onClick={() => dispatch({ type: "videoResolution", value: resolution })}>{resolution}</button>
                        ))}
                      </div>
                    </div>
                    <div className="canvasSettingGroup">
                      <span>Duração</span>
                      <div className="canvasDurationGrid">
                        {animationDurations.map((duration) => (
                          <button key={duration} className={state.settings.video.durationSeconds === duration ? "active" : ""} type="button" onClick={() => dispatch({ type: "videoDuration", value: duration })}>{duration}s</button>
                        ))}
                      </div>
                    </div>
                    <div className="canvasSettingGroup">
                      <span>Movimento</span>
                      <div className="canvasSegmented canvasSegmentedThree">
                        {([["subtle","Suave"],["natural","Natural"],["dynamic","Dinâmico"]] as const).map(([movement,label]) => (
                          <button key={movement} className={state.settings.video.movement === movement ? "active" : ""} type="button" onClick={() => dispatch({ type: "videoMovement", value: movement })}>{label}</button>
                        ))}
                      </div>
                    </div>
                    <div className="canvasSettingGroup">
                      <span>Proporção</span>
                      <div className="canvasRatioGrid">
                        {IMAGE_ANIMATION_ASPECT_RATIOS.map((ratio) => {
                          const glyph = ratioGlyph(ratio);
                          return (
                            <button key={ratio} className={state.settings.video.aspectRatio === ratio ? "active" : ""} type="button" onClick={() => dispatch({ type: "videoAspectRatio", value: ratio })}>
                              <i style={{ width: glyph.width, height: glyph.height }} /><b>{ratio}</b>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                <div className="canvasSettingGroup">
                  <span>Variações</span>
                  <div className="canvasSegmented">
                    {([1,2,3,4] as const).map((quantity) => (
                      <button key={quantity} className={state.settings.quantity === quantity ? "active" : ""} type="button" onClick={() => dispatch({ type: "quantity", value: quantity })}>x{quantity}</button>
                    ))}
                  </div>
                </div>

                <div className="canvasSettingsFooter">
                  <div className="canvasCreditEstimate">
                    {creditEstimate.credits !== null
                      ? <>Estimado <strong>{formatCredits(creditEstimate.credits)} créditos</strong>{connectedReferenceCount ? ` · ${connectedReferenceCount} ref${connectedReferenceCount === 1 ? "" : "s"} incluída${connectedReferenceCount === 1 ? "" : "s"}` : ""}</>
                      : creditEstimate.message}
                  </div>
                  <button type="button" className="canvasSettingsDone" onClick={() => { setSettingsOpen(false); setModelMenuOpen(null); }}>Pronto</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
