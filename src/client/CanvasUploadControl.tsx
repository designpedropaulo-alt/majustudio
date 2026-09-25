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

export function CanvasUploadControl({ projectId, node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = (file: File) => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      onNotify("Escolha uma imagem ou vídeo.");
      return;
    }

    const form = new FormData();
    form.append("file", file);
    form.append("projectId", projectId);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/canvas-assets");
    request.responseType = "json";
    onChange({ progress: 0, stage: "Preparando upload" });

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100)));
      onChange({ progress, stage: "Enviando referência" });
    });

    request.addEventListener("load", () => {
      const body = request.response as { asset?: CanvasAsset; error?: string } | null;
      if (request.status < 200 || request.status >= 300 || !body?.asset) {
        onChange({ progress: undefined, stage: "Falha no upload" });
        onNotify(body?.error === "video_duration_unavailable" ? "Não foi possível medir a duração real do vídeo." : "Não foi possível enviar a referência.");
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
      if (file) upload(file);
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
