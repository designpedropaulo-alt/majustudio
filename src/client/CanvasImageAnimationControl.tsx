import { useState } from "react";
import type { CanvasBoard, CanvasNode } from "../shared/canvas";
import {
  DEFAULT_IMAGE_ANIMATION_CONFIG,
  estimatedImageAnimationCredits,
  imageAnimationModelForResolution,
  type ImageAnimationConfig,
} from "../shared/image-animation-config";
import { StudioSelect } from "./StudioSelect";
import { executeCanvasImageAnimation } from "./generation-client";

type Props = {
  projectId: string;
  node: CanvasNode;
  board: CanvasBoard;
  sourceAssetId?: string;
  onChange: (patch: Partial<CanvasNode>) => void;
  onBoard: (board: CanvasBoard) => void;
  onSaveLabel: (label: string) => void;
  onNotify: (message: string) => void;
};

export function CanvasImageAnimationControl({
  projectId,
  node,
  board,
  sourceAssetId,
  onChange,
  onBoard,
  onSaveLabel,
  onNotify,
}: Props) {
  const [running, setRunning] = useState(false);
  const config = node.imageAnimationConfig ?? DEFAULT_IMAGE_ANIMATION_CONFIG;
  const estimated = estimatedImageAnimationCredits(config);
  const estimateLabel = estimated.toFixed(2).replace(".", ",");
  const rate = config.resolution === "1080p" ? 22 : 17;

  const updateConfig = (patch: Partial<ImageAnimationConfig>) => {
    const resolution = patch.resolution ?? config.resolution;
    const next: ImageAnimationConfig = {
      ...config,
      ...patch,
      resolution,
      model: imageAnimationModelForResolution(resolution),
    };
    onChange({ imageAnimationConfig: next, videoDurationSeconds: next.durationSeconds });
  };

  const run = async () => {
    if (running) return;
    if (!sourceAssetId) { onNotify("Conecte uma imagem ao bloco Animar."); return; }
    setRunning(true);
    onSaveLabel("Gerando animação…");
    try {
      const outcome = await executeCanvasImageAnimation({
        projectId,
        sourceNodeId: node.id,
        board,
        config,
      });
      onBoard(outcome.board);
      onSaveLabel("Salvo automaticamente");
      onNotify("Animação concluída e adicionada ao Canvas");
    } catch (error) {
      onSaveLabel("Erro na animação");
      onNotify(error instanceof Error ? error.message : "Falha ao animar imagem");
    } finally {
      setRunning(false);
    }
  };

  return <>
    {sourceAssetId
      ? <img className="canvasMediaPreview" src={`/api/assets/${sourceAssetId}/content`} alt="Imagem para animar" />
      : <div className="canvasMediaEmpty">Conecte a imagem para animar</div>}
    <div className="canvasSectionLabel">DIREÇÃO</div>
    <textarea className="canvasTextarea compact" placeholder="Como esta imagem deve ganhar movimento..." value={node.text} onChange={(event) => onChange({ text: event.target.value })} />
    <div className="canvasSectionLabel">ANIMAR IMAGEM</div>
    <div className="canvasSetting"><span>Modelo</span><span>{config.resolution === "1080p" ? "Kling 3.0 Turbo Pro" : "Kling 3.0 Turbo Standard"}</span></div>
    <div className="canvasSetting"><span>Resolução</span><StudioSelect ariaLabel="Resolução da animação" value={config.resolution} options={[{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }]} onChange={(value) => updateConfig({ resolution: value as ImageAnimationConfig["resolution"] })} /></div>
    <div className="canvasSetting"><span>Duração</span><StudioSelect ariaLabel="Duração da animação" value={String(config.durationSeconds)} options={Array.from({ length: 13 }, (_, index) => index + 3).map((value) => ({ value: String(value), label: `${value}s` }))} onChange={(value) => updateConfig({ durationSeconds: Number(value) })} /></div>
    <div className="canvasSetting"><span>Movimento</span><StudioSelect ariaLabel="Movimento da animação" value={config.movement} options={[{ value: "subtle", label: "Sutil" }, { value: "natural", label: "Natural" }, { value: "dynamic", label: "Dinâmico" }]} onChange={(value) => updateConfig({ movement: value as ImageAnimationConfig["movement"] })} /></div>
    <div className="canvasVideoCost"><strong>Estimativa total: ≈ {estimateLabel} créditos</strong><span>{config.durationSeconds}s × {rate} créditos/s · {config.resolution}. O valor real aparece no resultado após gerar.</span></div>
    <div className="canvasStatus"><i /> {sourceAssetId ? "Pronto para animar imagem" : "Conecte uma imagem fonte"}</div>
    <button className="canvasActionButton primary" type="button" disabled={running || !sourceAssetId} onClick={() => void run()}>{running ? "Gerando vídeo…" : `Gerar animação · ≈ ${estimateLabel} créditos`}</button>
  </>;
}
