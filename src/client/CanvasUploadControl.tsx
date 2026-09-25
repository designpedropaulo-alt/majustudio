import { useRef } from "react";
import type { CanvasNode } from "../shared/canvas";

type Props = {
  node: CanvasNode;
  onChange: (patch: Partial<CanvasNode>) => void;
  onNotify: (message: string) => void;
};

type LibraryAsset = {
  id: string;
  url: string;
  kind: "generated_image" | "video" | "identity";
};

export function CanvasUploadControl({ node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = (file: File) => {
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      onNotify("Escolha uma imagem ou vídeo.");
      return;
    }

    const form = new FormData();
    form.append("file", file);
    form.append("kind", isVideo ? "video" : "generated_image");
    form.append("name", file.name);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/library");
    request.responseType = "json";

    onChange({ progress: 0, stage: "Preparando upload" });

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100)));
      onChange({ progress, stage: "Enviando referência" });
    });

    request.addEventListener("load", () => {
      const body = request.response as { asset?: LibraryAsset; error?: string } | null;
      if (request.status < 200 || request.status >= 300 || !body?.asset) {
        onChange({ progress: undefined, stage: "Falha no upload" });
        onNotify("Não foi possível enviar a referência.");
        return;
      }

      onChange({
        assetId: body.asset.id,
        assetUrl: body.asset.url,
        progress: 100,
        stage: "Referência pronta",
      });
      onNotify("Referência adicionada");
    });

    request.addEventListener("error", () => {
      onChange({ progress: undefined, stage: "Falha no upload" });
      onNotify("Falha de rede no upload.");
    });

    request.send(form);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) upload(file);
        }}
      />
      <div
        className="canvasMediaPlaceholder"
        style={node.assetUrl ? {
          backgroundImage: `url(${node.assetUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          color: "transparent",
        } : undefined}
      >
        {node.assetId ? "REFERÊNCIA" : "IMAGEM OU VÍDEO"}
      </div>
      <button
        className="canvasActionButton"
        type="button"
        disabled={node.progress !== undefined && node.progress < 100}
        onClick={() => inputRef.current?.click()}
      >
        {node.progress !== undefined && node.progress < 100 ? `${node.progress}%` : node.assetId ? "Trocar arquivo" : "Escolher arquivo"}
      </button>
      <div className="canvasStatus"><i /> {node.stage || (node.assetId ? "Referência pronta" : "Pronto")}</div>
    </>
  );
}
