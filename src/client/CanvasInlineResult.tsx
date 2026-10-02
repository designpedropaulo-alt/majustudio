import type { CanvasNode } from "../shared/canvas";
import "./canvas-inline-result.css";

type Action = "reference" | "variation" | "animate" | "motion";
type Props = {
  result: CanvasNode;
  onAction: (action: Action) => void;
  onDownload: () => void;
};

function qualityLabel(value: string) {
  return value === "xhigh" ? "XHigh" : value === "max" ? "Max" : value[0].toUpperCase() + value.slice(1);
}

export function CanvasInlineResult({ result, onAction, onDownload }: Props) {
  if (!result.assetUrl) return null;
  const video = result.kind === "result_video" || result.assetMediaKind === "video";

  return <div className="canvasInlineResult" data-inline-result-id={result.id}>
    {video
      ? <video className="canvasMediaPreview" src={result.assetUrl} controls preload="metadata" />
      : <img className="canvasMediaPreview result" src={result.assetUrl} alt="Resultado gerado" />}

    {result.kind === "result_image" && result.imageGenerationConfig && <div className="canvasVideoCost">
      <strong>{result.imageGenerationConfig.model === "gpt-image-2.5-flare" ? "GPT Image 2.5 Flare" : "GPT Image 2.5 Sunburst"} · {qualityLabel(result.imageGenerationConfig.quality)} · {result.imageGenerationConfig.resolution} · {result.imageGenerationConfig.aspectRatio}</strong>
      <span>Estimado: {result.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {result.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span>
    </div>}

    {result.kind === "result_video" && <div className="canvasVideoCost">
      <strong>{result.title === "Resultado animação" ? result.stage ?? "Kling 3.0 Turbo · imagem → vídeo" : `Kling 3.0 Motion Control · ${result.videoGenerationConfig?.resolution ?? "720p"}`}</strong>
      <span>Estimado: {result.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {result.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span>
    </div>}

    <div className="canvasActionRow">
      {!video && <>
        <button className="canvasActionButton" type="button" onClick={() => onAction("reference")}>Referência</button>
        <button className="canvasActionButton" type="button" onClick={() => onAction("variation")}>Variação</button>
        <button className="canvasActionButton" type="button" onClick={() => onAction("animate")}>Animar</button>
      </>}
      <button className="canvasActionButton" type="button" onClick={onDownload}>{video ? "Baixar vídeo" : "Baixar"}</button>
    </div>
  </div>;
}
