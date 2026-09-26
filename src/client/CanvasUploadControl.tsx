import { useRef } from "react";
import type { CanvasNode } from "../shared/canvas";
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

async function videoFrame(file: File) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  const wait = (name: "loadedmetadata" | "seeked") => new Promise<void>((resolve, reject) => {
    const cleanup = () => { video.removeEventListener(name, done); video.removeEventListener("error", fail); };
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("video_frame_extract_failed")); };
    video.addEventListener(name, done, { once: true });
    video.addEventListener("error", fail, { once: true });
  });

  try {
    await wait("loadedmetadata");
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth || !video.videoHeight) throw new Error("video_frame_extract_failed");
    const safeEnd = Math.max(0, video.duration - 0.05);
    video.currentTime = Math.min(Math.max(video.duration * 0.05, 0.05), safeEnd);
    await wait("seeked");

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
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob?.size) throw new Error("video_frame_extract_failed");
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "video";
    return new File([blob], `${base}-source-frame.jpg`, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

export function CanvasUploadControl({ projectId, node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      onNotify("Escolha uma imagem ou vídeo.");
      return;
    }

    onChange({ progress: 0, stage: isVideo ? "Extraindo frame do vídeo" : "Preparando upload" });
    let frame: File | null = null;
    if (isVideo) {
      try { frame = await videoFrame(file); }
      catch {
        onChange({ progress: undefined, stage: "Falha ao preparar vídeo" });
        onNotify("Não foi possível extrair o frame de referência do vídeo.");
        return;
      }
    }

    const form = new FormData();
    form.append("file", file);
    form.append("projectId", projectId);
    if (frame) form.append("frame", frame);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/canvas-assets");
    request.responseType = "json";

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100)));
      onChange({ progress, stage: "Enviando referência" });
    });

    request.addEventListener("load", () => {
      const body = request.response as { asset?: CanvasAsset; error?: string } | null;
      if (request.status < 200 || request.status >= 300 || !body?.asset) {
        onChange({ progress: undefined, stage: "Falha no upload" });
        const message = body?.error === "video_duration_unavailable"
          ? "Não foi possível medir a duração real do vídeo."
          : body?.error === "video_source_frame_required" || body?.error === "invalid_video_source_frame"
            ? "Não foi possível preparar o frame de referência do vídeo."
            : "Não foi possível enviar a referência.";
        onNotify(message);
        return;
      }
      onChange({
        assetId: body.asset.id,
        assetUrl: body.asset.url,
        assetMediaKind: body.asset.mediaKind,
        progress: 100,
        stage: body.asset.mediaKind === "video" && body.asset.durationSeconds != null
          ? `Vídeo pronto · ${body.asset.durationSeconds.toFixed(1)}s`
          : "Referência pronta",
      });
      onNotify("Referência adicionada");
    });

    request.addEventListener("error", () => {
      onChange({ progress: undefined, stage: "Falha no upload" });
      onNotify("Falha de rede no upload.");
    });

    request.send(form);
  };

  return <>
    <input ref={inputRef} type="file" accept="image/*,video/mp4,video/quicktime,.m4v" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void upload(file);
    }} />
    {node.assetUrl ? (
      node.assetMediaKind === "video"
        ? <video className="canvasMediaPreview" src={node.assetUrl} muted controls preload="metadata" />
        : <img className="canvasMediaPreview" src={node.assetUrl} alt="Referência" />
    ) : (
      <div className="canvasMediaEmpty">Selecione uma imagem ou vídeo</div>
    )}
    <button className="canvasActionButton" type="button" disabled={node.progress !== undefined && node.progress < 100} onClick={() => inputRef.current?.click()}>
      {node.progress !== undefined && node.progress < 100 ? `${node.progress}%` : node.assetId ? "Trocar arquivo" : "Escolher arquivo"}
    </button>
    <div className="canvasStatus"><i /> {node.stage || (node.assetId ? "Referência pronta" : "Aguardando arquivo")}</div>
  </>;
}
