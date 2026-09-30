import { useRef, useState } from "react";
import { parseCanvasBoard, type CanvasNode } from "../shared/canvas";
import { downloadMedia } from "./media-download";
import "./canvas-media.css";

type Props = {
  projectId: string;
  node: CanvasNode;
  onChange: (patch: Partial<CanvasNode>) => void;
  onNotify: (message: string) => void;
};

type CanvasAsset = {
  id: string;
  url: string;
  mediaKind: "image" | "video";
  mimeType: string;
  durationSeconds: number | null;
};

type CanvasUploadResponse = {
  asset?: CanvasAsset;
  frameAsset?: { id: string; url: string } | null;
  error?: string;
};

type FFmpegInstance = {
  load: (options: { coreURL: string; wasmURL: string; classWorkerURL?: string }) => Promise<boolean>;
  writeFile: (path: string, data: Uint8Array) => Promise<void>;
  exec: (args: string[]) => Promise<number>;
  readFile: (path: string) => Promise<Uint8Array | string>;
  deleteFile?: (path: string) => Promise<void>;
  terminate?: () => void;
};

type FFmpegModule = { FFmpeg: new () => FFmpegInstance };
type FFmpegUtilModule = {
  fetchFile: (file: Blob | File | string) => Promise<Uint8Array>;
  toBlobURL: (url: string, mimeType: string) => Promise<string>;
};

const FFMPEG_MODULE_URL = "https://esm.sh/@ffmpeg/ffmpeg@0.12.15";
const FFMPEG_UTIL_URL = "https://esm.sh/@ffmpeg/util@0.12.2";
const FFMPEG_CORE_BASE_URL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, code: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(code)), timeoutMs);
    promise.then(
      (value) => { window.clearTimeout(timer); resolve(value); },
      (error) => { window.clearTimeout(timer); reject(error); },
    );
  });
}

function waitForVideo(video: HTMLVideoElement, eventName: "loadedmetadata" | "loadeddata" | "seeked", timeoutMs = 10000) {
  return new Promise<void>((resolve, reject) => {
    const done = () => finish();
    const fail = () => finish(new Error("video_read_failed"));
    const timer = window.setTimeout(() => finish(new Error("video_timeout")), timeoutMs);
    const finish = (error?: Error) => {
      window.clearTimeout(timer);
      video.removeEventListener(eventName, done);
      video.removeEventListener("error", fail);
      error ? reject(error) : resolve();
    };
    video.addEventListener(eventName, done, { once: true });
    video.addEventListener("error", fail, { once: true });
  });
}

async function readVideoDuration(file: File) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await waitForVideo(video, "loadedmetadata", 7000);
    return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

async function canDecodeVideoFrame(file: File) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await waitForVideo(video, "loadedmetadata", 8000);
    if (!Number.isFinite(video.duration) || video.duration <= 0) return false;
    const safeEnd = Math.max(0, video.duration - 0.05);
    video.currentTime = Math.min(Math.max(video.duration * 0.05, 0.03), safeEnd);
    await waitForVideo(video, "seeked", 8000);
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await waitForVideo(video, "loadeddata", 8000);
    }
    return video.videoWidth > 0 && video.videoHeight > 0;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

async function transcodeVideoForBrowser(file: File) {
  const [ffmpegModule, utilModule] = await withTimeout(Promise.all([
    import(/* @vite-ignore */ FFMPEG_MODULE_URL) as Promise<FFmpegModule>,
    import(/* @vite-ignore */ FFMPEG_UTIL_URL) as Promise<FFmpegUtilModule>,
  ]), 15_000, "video_transcode_module_timeout");
  const ffmpeg = new ffmpegModule.FFmpeg();
  const inputName = `input-${crypto.randomUUID()}${file.name.toLowerCase().endsWith(".mov") ? ".mov" : ".mp4"}`;
  const outputName = `compatible-${crypto.randomUUID()}.mp4`;
  try {
    const [coreURL, wasmURL] = await withTimeout(Promise.all([
      utilModule.toBlobURL(`${FFMPEG_CORE_BASE_URL}/ffmpeg-core.js`, "text/javascript"),
      utilModule.toBlobURL(`${FFMPEG_CORE_BASE_URL}/ffmpeg-core.wasm`, "application/wasm"),
    ]), 15_000, "video_transcode_core_timeout");
    const classWorkerURL = `${window.location.origin}/ffmpeg/worker.js`;
    await withTimeout(ffmpeg.load({ classWorkerURL, coreURL, wasmURL }), 20_000, "video_transcode_load_timeout");
    await withTimeout(ffmpeg.writeFile(inputName, await utilModule.fetchFile(file)), 15_000, "video_transcode_write_timeout");
    const exitCode = await withTimeout(ffmpeg.exec([
      "-i", inputName,
      "-map", "0:v:0",
      "-map", "0:a?",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      outputName,
    ]), 60_000, "video_transcode_exec_timeout");
    if (exitCode !== 0) throw new Error("video_transcode_failed");
    const result = await withTimeout(ffmpeg.readFile(outputName), 10_000, "video_transcode_read_timeout");
    if (!(result instanceof Uint8Array) || result.byteLength === 0) throw new Error("video_transcode_failed");
    const copy = new Uint8Array(result.byteLength);
    copy.set(result);
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "video";
    return new File([copy.buffer], `${base}-compatible.mp4`, { type: "video/mp4" });
  } finally {
    try { await ffmpeg.deleteFile?.(inputName); } catch { /* best effort */ }
    try { await ffmpeg.deleteFile?.(outputName); } catch { /* best effort */ }
    ffmpeg.terminate?.();
  }
}

async function extractFrameFromVideo(assetUrl: string, name: string) {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.src = assetUrl;
  try {
    await waitForVideo(video, "loadedmetadata", 15000);
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error("video_frame_extract_failed");

    const safeEnd = Math.max(0, video.duration - 0.05);
    const target = Math.min(Math.max(video.duration * 0.1, 0.05), safeEnd);
    video.currentTime = target;
    await waitForVideo(video, "seeked", 15000);
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await waitForVideo(video, "loadeddata", 15000);
    }
    if (!video.videoWidth || !video.videoHeight) throw new Error("video_frame_extract_failed");

    const maxEdge = 2048;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(16, Math.round(video.videoWidth * scale));
    const height = Math.max(16, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("video_frame_extract_failed");
    context.drawImage(video, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
    if (!blob?.size) throw new Error("video_frame_extract_failed");
    const base = name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "video";
    return new File([blob], `${base}-frame.jpg`, { type: "image/jpeg" });
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

async function extractPosterFrame(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const frame = await extractFrameFromVideo(url, file.name);
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "video";
    return new File([frame], `${base}-poster-frame.jpg`, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadImageAsset(projectId: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  form.append("projectId", projectId);
  const response = await fetch("/api/canvas-assets", { method: "POST", body: form });
  const body = await response.json().catch(() => null) as { asset?: CanvasAsset; error?: string } | null;
  if (!response.ok || !body?.asset) throw new Error(body?.error || "frame_upload_failed");
  return body.asset;
}

async function appendFrameNode(projectId: string, sourceNode: CanvasNode, asset: CanvasAsset) {
  const response = await fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" });
  const payload = await response.json().catch(() => null) as { board?: unknown } | null;
  const board = parseCanvasBoard(payload?.board);
  if (!response.ok || !board) throw new Error("canvas_load_failed");

  const frameNode: CanvasNode = {
    id: crypto.randomUUID(),
    kind: "upload",
    x: sourceNode.x + 340,
    y: sourceNode.y,
    title: "Frame extraído",
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
    assetId: asset.id,
    assetUrl: asset.url,
    assetMediaKind: "image",
    progress: 100,
    stage: "Frame extraído do vídeo",
  };
  const next = { ...board, nodes: [...board.nodes, frameNode] };
  const save = await fetch(`/api/projects/${projectId}/canvas`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ board: next }),
  });
  if (!save.ok) throw new Error("canvas_save_failed");
  localStorage.setItem(`majustudio-canvas:${projectId}`, JSON.stringify(next));
}

export function CanvasUploadControl({ projectId, node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [extractingFrame, setExtractingFrame] = useState(false);

  const upload = async (file: File) => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      onNotify("Escolha uma imagem ou vídeo.");
      return;
    }

    onChange({ progress: 0, stage: isVideo ? "Verificando compatibilidade do vídeo" : "Preparando upload" });

    let uploadFile = file;
    if (isVideo) {
      const compatible = await canDecodeVideoFrame(file);
      try {
        uploadFile = !compatible
          ? await (async () => {
            onChange({ progress: 0, stage: "Convertendo vídeo para compatibilidade" });
            onNotify("Convertendo vídeo para MP4 compatível…");
            return transcodeVideoForBrowser(file);
          })()
          : file;
      } catch (error) {
        console.error("video_transcode_failed", error);
        uploadFile = file;
        onChange({ progress: 0, stage: "Conversão indisponível · enviando original" });
        onNotify("A conversão automática não respondeu. Enviando o vídeo original…");
      }
    }

    const clientDuration = isVideo ? await readVideoDuration(uploadFile) : null;
    let posterFrame: File | null = null;
    if (isVideo) {
      try {
        onChange({ progress: 0, stage: "Preparando miniatura do vídeo" });
        posterFrame = await extractPosterFrame(uploadFile);
      } catch {
        posterFrame = null;
      }
    }

    const form = new FormData();
    form.append("file", uploadFile);
    form.append("projectId", projectId);
    if (clientDuration != null) form.append("durationSeconds", String(clientDuration));
    if (posterFrame) form.append("frame", posterFrame);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/canvas-assets");
    request.responseType = "json";

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100)));
      onChange({ progress, stage: isVideo ? "Enviando vídeo" : "Enviando referência" });
    });

    request.addEventListener("load", () => {
      const body = request.response as CanvasUploadResponse | null;
      if (request.status < 200 || request.status >= 300 || !body?.asset) {
        onChange({ progress: undefined, stage: "Falha no upload" });
        const message = body?.error === "video_duration_unavailable"
          ? "Não foi possível medir a duração do vídeo. Tente MP4/H.264."
          : body?.error === "invalid_file_size"
            ? "O arquivo excede o limite de upload."
            : body?.error === "invalid_video_content"
              ? "Formato de vídeo não reconhecido. Tente MP4 ou MOV."
              : `Não foi possível enviar o arquivo${body?.error ? ` (${body.error})` : ""}.`;
        onNotify(message);
        return;
      }
      onChange({
        assetId: body.asset.id,
        assetUrl: body.asset.url,
        assetMediaKind: body.asset.mediaKind,
        videoPosterAssetId: body.asset.mediaKind === "video" ? body.frameAsset?.id : undefined,
        videoPosterUrl: body.asset.mediaKind === "video" ? body.frameAsset?.url : undefined,
        videoDurationSeconds: body.asset.mediaKind === "video" && body.asset.durationSeconds != null ? body.asset.durationSeconds : undefined,
        progress: 100,
        stage: body.asset.mediaKind === "video" && body.asset.durationSeconds != null
          ? `Vídeo pronto · ${body.asset.durationSeconds.toFixed(1)}s`
          : "Referência pronta",
      });
      onNotify(body.asset.mediaKind === "video" ? "Vídeo adicionado" : "Referência adicionada");
    });

    request.addEventListener("error", () => {
      onChange({ progress: undefined, stage: "Falha no upload" });
      onNotify("Falha de rede no upload.");
    });

    request.send(form);
  };

  const extractFrame = async () => {
    if (extractingFrame || node.assetMediaKind !== "video" || !node.assetUrl) return;
    setExtractingFrame(true);
    onNotify("Extraindo frame do vídeo…");
    try {
      let frame: File;
      if (node.videoPosterUrl) {
        const response = await fetch(node.videoPosterUrl, { cache: "no-store" });
        if (!response.ok) throw new Error("poster_fetch_failed");
        const blob = await response.blob();
        frame = new File([blob], "poster-frame.jpg", { type: blob.type || "image/jpeg" });
      } else {
        frame = await extractFrameFromVideo(node.assetUrl, node.title || "video");
      }
      const asset = await uploadImageAsset(projectId, frame);
      await appendFrameNode(projectId, node, asset);
      onNotify("Frame extraído e criado em outro bloco");
      window.setTimeout(() => window.location.reload(), 250);
    } catch {
      onNotify("Falha ao extrair o frame do vídeo.");
    } finally {
      setExtractingFrame(false);
    }
  };

  return <>
    <input ref={inputRef} type="file" accept="image/*,video/mp4,video/quicktime,.m4v" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void upload(file);
    }} />
    {node.assetUrl ? (
      node.assetMediaKind === "video"
        ? <video className="canvasMediaPreview" src={node.assetUrl} poster={node.videoPosterUrl} muted controls playsInline preload="metadata" />
        : <img className="canvasMediaPreview" src={node.assetUrl} alt="Referência" />
    ) : (
      <div className="canvasMediaEmpty">Selecione uma imagem ou vídeo</div>
    )}
    <div className="canvasActionRow">
      <button className="canvasActionButton" type="button" disabled={node.progress !== undefined && node.progress < 100} onClick={() => inputRef.current?.click()}>
        {node.progress !== undefined && node.progress < 100 ? `${node.progress}%` : node.assetId ? "Trocar arquivo" : "Escolher arquivo"}
      </button>
      {node.assetUrl && <button className="canvasActionButton" type="button" onClick={() => void downloadMedia(node.assetUrl!, node.title || "majustudio-media", node.assetMediaKind)}>Baixar</button>}
      {node.assetMediaKind === "video" && node.assetUrl && <button className="canvasActionButton" type="button" disabled={extractingFrame} onClick={() => void extractFrame()}>{extractingFrame ? "Extraindo frame…" : "Extrair frame"}</button>}
    </div>
    <div className="canvasStatus"><i /> {node.stage || (node.assetId ? "Referência pronta" : "Aguardando arquivo")}</div>
  </>;
}
