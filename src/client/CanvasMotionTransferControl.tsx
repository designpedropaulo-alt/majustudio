import { useMemo, useState } from "react";
import type { CanvasBoard, CanvasNode } from "../shared/canvas";
import { DEFAULT_MOTION_VIDEO_CONFIG, MOTION_CHARACTER_ORIENTATIONS, MOTION_VIDEO_RESOLUTIONS, estimatedMotionCredits, type MotionVideoGenerationConfig } from "../shared/video-generation-config";
import { StudioSelect } from "./StudioSelect";
import { executeCanvasVideoReplication } from "./generation-client";

type Props = {
  projectId: string;
  node: CanvasNode;
  board: CanvasBoard;
  sourceAssetId?: string;
  anchorConnected: boolean;
  dnaConnected: boolean;
  onChange: (patch: Partial<CanvasNode>) => void;
  onBoard: (board: CanvasBoard) => void;
  onSaveLabel: (label: string) => void;
  onNotify: (message: string) => void;
};

export function CanvasMotionTransferControl({
  projectId,
  node,
  board,
  sourceAssetId,
  anchorConnected,
  dnaConnected,
  onChange,
  onBoard,
  onSaveLabel,
  onNotify,
}: Props) {
  const [running, setRunning] = useState(false);
  const config = node.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG;
  const rate = config.resolution === "1080p" ? 15 : 9;
  const maxSeconds = config.characterOrientation === "image" ? 10 : 30;
  const sourceNode = useMemo(() => board.nodes.find((candidate) => candidate.assetId === sourceAssetId), [board.nodes, sourceAssetId]);
  const durationText = sourceNode?.stage?.match(/(\d+(?:\.\d+)?)s/)?.[1];
  const duration = sourceNode?.videoDurationSeconds ?? (durationText ? Number(durationText) : null);
  const estimated = duration && Number.isFinite(duration) ? estimatedMotionCredits(duration, config.resolution) : null;
  const durationLabel = duration && Number.isFinite(duration) ? `${duration.toFixed(1).replace(".", ",")}s` : null;
  const estimateLabel = estimated != null ? estimated.toFixed(2).replace(".", ",") : null;
  const exceedsLimit = duration != null && duration > maxSeconds;

  const updateConfig = (patch: Partial<MotionVideoGenerationConfig>) => {
    onChange({ videoGenerationConfig: { ...config, ...patch } });
  };

  const run = async () => {
    if (running) return;
    if (!sourceAssetId) { onNotify("Conecte o vídeo de movimento ao bloco Replicar."); return; }
    if (!anchorConnected) { onNotify("Conecte uma imagem da MAJU como Âncora."); return; }
    if (exceedsLimit) { onNotify(`Este modo aceita no máximo ${maxSeconds}s. Use um vídeo menor ou altere a orientação.`); return; }
    setRunning(true);
    onSaveLabel("Gerando vídeo…");
    try {
      const outcome = await executeCanvasVideoReplication({ projectId, sourceNodeId: node.id, board });
      onBoard(outcome.board);
      onSaveLabel("Salvo automaticamente");
      onNotify("Motion Transfer concluído e adicionado ao Canvas");
    } catch (error) {
      onSaveLabel("Erro no vídeo");
      onNotify(error instanceof Error ? error.message : "Falha no Motion Transfer");
    } finally {
      setRunning(false);
    }
  };

  return <>
    {sourceAssetId
      ? <video className="canvasMediaPreview" src={`/api/assets/${sourceAssetId}/content`} muted controls preload="metadata" />
      : <div className="canvasMediaEmpty video">Conecte o vídeo de movimento</div>}
    <div className="canvasSectionLabel">DIREÇÃO</div>
    <textarea className="canvasTextarea compact" placeholder="Como a MAJU deve seguir o vídeo..." value={node.text} onChange={(event) => onChange({ text: event.target.value })} />
    <div className="canvasSectionLabel">MOTION TRANSFER</div>
    <div className="canvasSetting"><span>Modelo</span><span>Kling 3.0 Motion Control</span></div>
    <div className="canvasSetting"><span>Resolução</span><StudioSelect ariaLabel="Resolução do Motion Transfer" value={config.resolution} options={MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateConfig({ resolution: value as MotionVideoGenerationConfig["resolution"] })} /></div>
    <div className="canvasSetting"><span>Orientação</span><StudioSelect ariaLabel="Orientação do personagem" value={config.characterOrientation} options={MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "video" ? "Seguir vídeo · até 30s" : "Seguir imagem · até 10s" }))} onChange={(value) => updateConfig({ characterOrientation: value as MotionVideoGenerationConfig["characterOrientation"] })} /></div>
    <div className="canvasSetting"><span>Âncora</span><span>{anchorConnected ? "Imagem conectada" : "Conecte uma imagem da MAJU"}</span></div>
    <div className="canvasSetting"><span>Identidade</span><span>{dnaConnected ? "MAJU · via DNA conectado" : "Imagem âncora · DNA opcional"}</span></div>
    <div className="canvasVideoCost">
      <strong>{estimateLabel ? `Estimativa total: ≈ ${estimateLabel} créditos` : `${rate} créditos/s · ${config.resolution}`}</strong>
      <span>{estimateLabel && durationLabel ? `${durationLabel} × ${rate} créditos/s · ${config.resolution}. O valor real aparece no resultado após gerar.` : `Conecte o vídeo para calcular o total antes de gerar. Limite: ${maxSeconds}s.`}</span>
      {exceedsLimit && <span>O vídeo excede o limite de {maxSeconds}s desta orientação.</span>}
    </div>
    <div className="canvasStatus"><i /> {sourceAssetId && anchorConnected && !exceedsLimit ? "Pronto para Motion Transfer" : exceedsLimit ? "Ajuste a duração ou orientação" : "Conecte vídeo fonte + imagem âncora"}</div>
    <button className="canvasActionButton primary" type="button" disabled={running || !sourceAssetId || !anchorConnected || exceedsLimit} onClick={() => void run()}>{running ? "Gerando vídeo…" : estimateLabel ? `Gerar Motion Transfer · ≈ ${estimateLabel} créditos` : "Gerar Motion Transfer"}</button>
  </>;
}
