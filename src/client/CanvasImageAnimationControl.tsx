import { useState } from "react";
import type { CanvasBoard, CanvasNode } from "../shared/canvas";
import {
  DEFAULT_IMAGE_ANIMATION_CONFIG,
  estimatedImageAnimationCredits,
  imageAnimationModelForResolution,
  type ImageAnimationConfig,
} from "../shared/image-animation-config";
import { CanvasPromptMentions } from "./CanvasPromptMentions";
import { StudioSelect } from "./StudioSelect";
import { GenerationExecutionError } from "./generation-error-diagnostics";
import { executeCanvasImageAnimation, type GenerationExecutionStatus } from "./generation-client";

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

export function CanvasImageAnimationControl({ projectId, node, board, sourceAssetId, onChange, onBoard, onSaveLabel, onNotify }: Props) {
  const [running, setRunning] = useState(false);
  const [retryableFailure, setRetryableFailure] = useState(true);
  const config = node.imageAnimationConfig ?? DEFAULT_IMAGE_ANIMATION_CONFIG;
  const estimated = estimatedImageAnimationCredits(config);
  const estimateLabel = estimated.toFixed(2).replace(".", ",");
  const rate = config.resolution === "1080p" ? 22 : 17;
  const canResume = !running && (node.runStatus === "pending" || node.runStatus === "claimed" || node.runStatus === "running");
  const failed = node.runStatus === "failed";
  const completed = node.runStatus === "completed";
  const statusLabel = running || canResume || failed || completed ? (node.stage || (failed ? "Erro na geração" : completed ? "Concluído" : "Gerando")) : sourceAssetId ? "Pronto para animar imagem" : "Conecte uma imagem fonte";

  const updateConfig = (patch: Partial<ImageAnimationConfig>) => {
    const resolution = patch.resolution ?? config.resolution;
    const next: ImageAnimationConfig = { ...config, ...patch, resolution, model: imageAnimationModelForResolution(resolution) };
    setRetryableFailure(true);
    onChange({ imageAnimationConfig: next, videoDurationSeconds: next.durationSeconds });
  };

  const updatePrompt = (patch: Partial<CanvasNode>) => {
    setRetryableFailure(true);
    onChange(patch);
  };

  const run = async () => {
    if (running) return;
    if (!sourceAssetId) { onNotify("Conecte uma imagem ao bloco Animar."); return; }
    if (failed && !retryableFailure) { onNotify(node.stage || "Corrija a configuração antes de gerar novamente."); return; }
    setRunning(true);
    onChange({ runStatus: "pending", progress: undefined, stage: canResume ? "Retomando geração" : "Preparando" });
    onSaveLabel(canResume ? "Retomando animação…" : "Gerando animação…");
    try {
      const outcome = await executeCanvasImageAnimation({ projectId, sourceNodeId: node.id, board, config, onStatus: (status) => onChange(nodePatchForStatus(status)) });
      setRetryableFailure(true);
      onBoard(withCompletedSource(outcome.board, node.id, outcome.job.id));
      onSaveLabel("Salvo automaticamente");
      onNotify("Animação concluída e adicionada ao Canvas");
    } catch (error) {
      const diagnostic = error instanceof GenerationExecutionError ? error : null;
      setRetryableFailure(diagnostic?.retryable ?? true);
      onChange({ runStatus: "failed", progress: undefined, stage: diagnostic?.message || "A geração falhou. Tente novamente." });
      onSaveLabel("Erro na animação");
      onNotify(diagnostic ? `${diagnostic.message} · código: ${diagnostic.code}` : "Falha ao animar imagem");
    } finally { setRunning(false); }
  };

  const buttonLabel = running ? "Gerando vídeo…" : canResume ? "Retomar animação" : failed ? (retryableFailure ? "Tentar novamente" : "Corrija antes de gerar") : `Gerar animação · ≈ ${estimateLabel} créditos`;

  return <>
    {sourceAssetId ? <img className="canvasMediaPreview" src={`/api/assets/${sourceAssetId}/content`} alt="Imagem para animar" /> : <div className="canvasMediaEmpty">Conecte a imagem para animar</div>}
    <div className="canvasSectionLabel">DIREÇÃO</div>
    <CanvasPromptMentions node={node} board={board} onChange={updatePrompt} />
    <div className="canvasSectionLabel">ANIMAR IMAGEM</div>
    <div className="canvasSetting"><span>Modelo</span><span>{config.resolution === "1080p" ? "Kling 3.0 Turbo Pro" : "Kling 3.0 Turbo Standard"}</span></div>
    <div className="canvasSetting"><span>Resolução</span><StudioSelect ariaLabel="Resolução da animação" value={config.resolution} options={[{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }]} onChange={(value) => updateConfig({ resolution: value as ImageAnimationConfig["resolution"] })} /></div>
    <div className="canvasSetting"><span>Duração</span><StudioSelect ariaLabel="Duração da animação" value={String(config.durationSeconds)} options={Array.from({ length: 13 }, (_, index) => index + 3).map((value) => ({ value: String(value), label: `${value}s` }))} onChange={(value) => updateConfig({ durationSeconds: Number(value) })} /></div>
    <div className="canvasSetting"><span>Movimento</span><StudioSelect ariaLabel="Movimento da animação" value={config.movement} options={[{ value: "subtle", label: "Sutil" }, { value: "natural", label: "Natural" }, { value: "dynamic", label: "Dinâmico" }]} onChange={(value) => updateConfig({ movement: value as ImageAnimationConfig["movement"] })} /></div>
    <div className="canvasVideoCost"><strong>Estimativa total: ≈ {estimateLabel} créditos</strong><span>{config.durationSeconds}s × {rate} créditos/s · {config.resolution}. O valor real aparece no resultado após gerar.</span></div>
    <div className={`canvasStatus${failed ? " failed" : running || canResume ? " running" : ""}`}><i /> {statusLabel}{completed && node.progress === 100 ? " · 100%" : ""}</div>
    <button className="canvasActionButton primary" type="button" disabled={running || !sourceAssetId || (failed && !retryableFailure)} onClick={() => void run()}>{buttonLabel}</button>
  </>;
}
