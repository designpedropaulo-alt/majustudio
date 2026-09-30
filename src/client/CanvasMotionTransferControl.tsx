import { useMemo, useState } from "react";
import type { CanvasBoard, CanvasNode } from "../shared/canvas";
import { DEFAULT_MOTION_VIDEO_CONFIG, MOTION_CHARACTER_ORIENTATIONS, MOTION_VIDEO_RESOLUTIONS, estimatedMotionCredits, type MotionVideoGenerationConfig } from "../shared/video-generation-config";
import { CanvasPromptMentions } from "./CanvasPromptMentions";
import { StudioSelect } from "./StudioSelect";
import { GenerationExecutionError } from "./generation-error-diagnostics";
import { executeCanvasVideoReplication, type GenerationExecutionStatus } from "./generation-client";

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

function nodePatchForStatus(status: GenerationExecutionStatus): Partial<CanvasNode> {
  return {
    runId: status.jobId,
    runStatus: status.status === "succeeded" ? "completed" : status.status === "failed" ? "failed" : status.status === "running" ? "running" : "pending",
    progress: status.progress,
    stage: status.stage,
  };
}

function withCompletedSource(board: CanvasBoard, nodeId: string, jobId: string): CanvasBoard {
  return {
    ...board,
    nodes: board.nodes.map((item) => item.id === nodeId ? { ...item, runId: jobId, runStatus: "completed", progress: 100, stage: "Concluído" } : item),
  };
}

export function CanvasMotionTransferControl({ projectId, node, board, sourceAssetId, anchorConnected, dnaConnected, onChange, onBoard, onSaveLabel, onNotify }: Props) {
  const [running, setRunning] = useState(false);
  const [retryableFailure, setRetryableFailure] = useState(true);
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
  const canResume = !running && (node.runStatus === "pending" || node.runStatus === "claimed" || node.runStatus === "running");
  const failed = node.runStatus === "failed";
  const completed = node.runStatus === "completed";
  const ready = Boolean(sourceAssetId && anchorConnected && !exceedsLimit);
  const statusLabel = running || canResume || failed || completed ? (node.stage || (failed ? "Erro na geração" : completed ? "Concluído" : "Gerando")) : ready ? "Pronto para Motion Transfer" : exceedsLimit ? "Ajuste a duração ou orientação" : "Conecte vídeo fonte + imagem âncora";

  const updateConfig = (patch: Partial<MotionVideoGenerationConfig>) => {
    setRetryableFailure(true);
    onChange({ videoGenerationConfig: { ...config, ...patch } });
  };

  const updatePrompt = (patch: Partial<CanvasNode>) => {
    setRetryableFailure(true);
    onChange(patch);
  };

  const run = async () => {
    if (running) return;
    if (!sourceAssetId) { onNotify("Conecte o vídeo de movimento ao bloco Replicar."); return; }
    if (!anchorConnected) { onNotify("Conecte uma imagem da MAJU como Âncora."); return; }
    if (exceedsLimit) { onNotify(`Este modo aceita no máximo ${maxSeconds}s. Use um vídeo menor ou altere a orientação.`); return; }
    if (failed && !retryableFailure) { onNotify(node.stage || "Corrija os arquivos ou ajustes antes de gerar novamente."); return; }
    setRunning(true);
    onChange({ runStatus: "pending", progress: undefined, stage: canResume ? "Retomando geração" : "Preparando" });
    onSaveLabel(canResume ? "Retomando vídeo…" : "Gerando vídeo…");
    try {
      const outcome = await executeCanvasVideoReplication({ projectId, sourceNodeId: node.id, board, onStatus: (status) => onChange(nodePatchForStatus(status)) });
      setRetryableFailure(true);
      onBoard(withCompletedSource(outcome.board, node.id, outcome.job.id));
      onSaveLabel("Salvo automaticamente");
      onNotify("Motion Transfer concluído e adicionado ao Canvas");
    } catch (error) {
      const diagnostic = error instanceof GenerationExecutionError ? error : null;
      setRetryableFailure(diagnostic?.retryable ?? true);
      onChange({ runStatus: "failed", progress: undefined, stage: diagnostic?.message || "A geração falhou. Tente novamente." });
      onSaveLabel("Erro no vídeo");
      onNotify(diagnostic ? `${diagnostic.message} · código: ${diagnostic.code}` : "Falha no Motion Transfer");
    } finally { setRunning(false); }
  };

  const buttonLabel = running ? "Gerando vídeo…" : canResume ? "Retomar Motion Transfer" : failed ? (retryableFailure ? "Tentar novamente" : "Corrija antes de gerar") : estimateLabel ? `Gerar Motion Transfer · ≈ ${estimateLabel} créditos` : "Gerar Motion Transfer";

  return <>
    {sourceAssetId ? <video className="canvasMediaPreview" src={`/api/assets/${sourceAssetId}/content`} muted controls preload="metadata" /> : <div className="canvasMediaEmpty video">Conecte o vídeo de movimento</div>}
    <div className="canvasSectionLabel">DIREÇÃO</div>
    <CanvasPromptMentions node={node} board={board} onChange={updatePrompt} />
    <div className="canvasSectionLabel">MOTION TRANSFER</div>
    <div className="canvasSetting"><span>Modelo</span><span>Kling 3.0 Motion Control</span></div>
    <div className="canvasSetting"><span>Resolução</span><StudioSelect ariaLabel="Resolução do Motion Transfer" value={config.resolution} options={MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateConfig({ resolution: value as MotionVideoGenerationConfig["resolution"] })} /></div>
    <div className="canvasSetting"><span>Orientação</span><StudioSelect ariaLabel="Orientação do personagem" value={config.characterOrientation} options={MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "video" ? "Seguir vídeo · até 30s" : "Seguir imagem · até 10s" }))} onChange={(value) => updateConfig({ characterOrientation: value as MotionVideoGenerationConfig["characterOrientation"] })} /></div>
    <div className="canvasSetting"><span>Âncora</span><span>{anchorConnected ? "Imagem conectada" : "Conecte uma imagem da MAJU"}</span></div>
    <div className="canvasSetting"><span>Identidade</span><span>{dnaConnected ? "MAJU · via DNA conectado" : "Imagem âncora · DNA opcional"}</span></div>
    <div className="canvasVideoCost"><strong>{estimateLabel ? `Estimativa total: ≈ ${estimateLabel} créditos` : `${rate} créditos/s · ${config.resolution}`}</strong><span>{estimateLabel && durationLabel ? `${durationLabel} × ${rate} créditos/s · ${config.resolution}. O valor real aparece no resultado após gerar.` : `Conecte o vídeo para calcular o total antes de gerar. Limite: ${maxSeconds}s.`}</span>{exceedsLimit && <span>O vídeo excede o limite de {maxSeconds}s desta orientação.</span>}</div>
    <div className={`canvasStatus${failed ? " failed" : running || canResume ? " running" : ""}`}><i /> {statusLabel}{completed && node.progress === 100 ? " · 100%" : ""}</div>
    <button className="canvasActionButton primary" type="button" disabled={running || !sourceAssetId || !anchorConnected || exceedsLimit || (failed && !retryableFailure)} onClick={() => void run()}>{buttonLabel}</button>
  </>;
}
