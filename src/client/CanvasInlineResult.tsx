import { useEffect, useMemo, useState } from "react";
import type { CanvasNode, CanvasResultItem } from "../shared/canvas";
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

function downloadVariation(item: CanvasResultItem) {
  if (!item.assetUrl) return;
  const link = document.createElement("a");
  link.href = item.assetUrl;
  link.download = `maju-resultado-${item.id}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function CanvasInlineResult({ result, onAction, onDownload }: Props) {
  const video = result.kind === "result_video" || result.assetMediaKind === "video";
  const variations = useMemo(() => video ? [] : result.resultItems ?? [], [result.resultItems, video]);
  const [selectedId, setSelectedId] = useState(result.id);

  useEffect(() => {
    setSelectedId(result.id);
  }, [result.id]);

  if (!result.assetUrl) return null;

  const selectedVariation = variations.find((item) => item.id === selectedId);
  const selectedIsLatest = !selectedVariation || selectedVariation.id === result.id;
  const activeUrl = selectedVariation?.assetUrl ?? result.assetUrl;
  const selectedIndex = selectedVariation ? variations.findIndex((item) => item.id === selectedVariation.id) : -1;

  return <div className="canvasInlineResult" data-inline-result-id={result.id} data-inline-variation-count={variations.length || 1}>
    {video
      ? <video className="canvasMediaPreview" src={activeUrl} controls preload="metadata" />
      : <img className="canvasMediaPreview result" src={activeUrl} alt="Resultado gerado" />}

    {variations.length > 1 && <div className="canvasInlineVariations" aria-label={`${variations.length} variações geradas`}>
      <div className="canvasInlineVariationHeader"><strong>x{variations.length}</strong><span>{selectedIndex >= 0 ? `${selectedIndex + 1}/${variations.length}` : `${variations.length}/${variations.length}`}</span></div>
      <div className="canvasInlineVariationStrip">
        {variations.map((item, index) => <button key={item.id} className={item.id === selectedId ? "active" : ""} type="button" title={`Variação ${index + 1}`} aria-label={`Ver variação ${index + 1}`} onClick={() => setSelectedId(item.id)}><img src={item.assetUrl} alt="" /></button>)}
      </div>
    </div>}

    {result.kind === "result_image" && result.imageGenerationConfig && <div className="canvasVideoCost">
      <strong>{result.imageGenerationConfig.model === "gpt-image-2.5-flare" ? "GPT Image 2.5 Flare" : "GPT Image 2.5 Sunburst"} · {qualityLabel(result.imageGenerationConfig.quality)} · {result.imageGenerationConfig.resolution} · {result.imageGenerationConfig.aspectRatio}</strong>
      <span>Estimado: {result.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {result.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span>
    </div>}

    {result.kind === "result_video" && <div className="canvasVideoCost">
      <strong>{result.title === "Resultado animação" ? result.stage ?? "Kling 3.0 Turbo · imagem → vídeo" : `Kling 3.0 Motion Control · ${result.videoGenerationConfig?.resolution ?? "720p"}`}</strong>
      <span>Estimado: {result.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {result.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span>
    </div>}

    <div className="canvasActionRow">
      {!video && selectedIsLatest && <>
        <button className="canvasActionButton" type="button" onClick={() => onAction("reference")}>Referência</button>
        <button className="canvasActionButton" type="button" onClick={() => onAction("variation")}>Variação</button>
        <button className="canvasActionButton" type="button" onClick={() => onAction("animate")}>Animar</button>
      </>}
      {!selectedIsLatest && <span className="canvasVariationPreviewHint">Visualizando variação {selectedIndex + 1}</span>}
      <button className="canvasActionButton" type="button" onClick={() => selectedVariation && !selectedIsLatest ? downloadVariation(selectedVariation) : onDownload()}>{video ? "Baixar vídeo" : "Baixar"}</button>
    </div>
  </div>;
}
