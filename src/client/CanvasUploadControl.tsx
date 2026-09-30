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

type CanvasUploadResponse = {
  asset?: CanvasAsset;
  frameAsset?: { id: string; url: string } | null;
  error?: string;
};

export function CanvasUploadControl({ projectId, node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      onNotify("Escolha uma imagem ou vídeo.");
      return;
    }

    onChange({ progress: 0, stage: isVideo ? "Enviando vídeo" : "Enviando imagem" });
    const form = new FormData();
    form.append("file", file);
    form.append("projectId", projectId);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/canvas-assets");
    request.responseType = "json";
    request.timeout = 120_000;

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100)));
      onChange({ progress, stage: isVideo ? "Enviando vídeo" : "Enviando imagem" });
    });

    request.addEventListener("load", () => {
      const body = request.response as CanvasUploadResponse | null;
      if (request.status < 200 || request.status >= 300 || !body?.asset) {
        onChange({ progress: undefined, stage: "Falha no upload" });
        const message = body?.error === "video_duration_unavailable"
          ? "A duração do vídeo não pôde ser identificada. Exporte em MP4 ou MOV padrão."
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
          : "Upload pronto",
      });
      onNotify(body.asset.mediaKind === "video" ? "Vídeo adicionado" : "Imagem adicionada");
    });

    const failUpload = (message: string) => {
      onChange({ progress: undefined, stage: "Falha no upload" });
      onNotify(message);
    };
    request.addEventListener("error", () => failUpload("Falha de rede no upload."));
    request.addEventListener("timeout", () => failUpload("O upload demorou demais. Tente novamente."));
    request.addEventListener("abort", () => failUpload("Upload cancelado."));
    request.send(form);
  };

  const chooseFile = () => inputRef.current?.click();

  return <>
    <input ref={inputRef} type="file" accept="image/*,video/mp4,video/quicktime,.m4v" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void upload(file);
    }} />
    {node.assetUrl ? (
      node.assetMediaKind === "video"
        ? <video className="canvasMediaPreview" src={node.assetUrl} poster={node.videoPosterUrl} muted controls playsInline preload="metadata" />
        : <img className="canvasMediaPreview" src={node.assetUrl} alt="Upload" />
    ) : (
      <button className="canvasMediaEmpty canvasUploadDropTarget" type="button" onClick={chooseFile}>
        <span>＋</span>
        <small>Upload</small>
      </button>
    )}
    {node.progress !== undefined && node.progress < 100 && <div className="canvasUploadOnlyHint">Enviando · {node.progress}%</div>}
    {node.runStatus === "failed" && <div className="canvasUploadOnlyHint">Falha no upload</div>}
  </>;
}
