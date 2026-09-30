import { useMemo, useState } from "react";
import type { CanvasBoard, CanvasNode } from "../shared/canvas";
import {
  DEFAULT_IMAGE_ANIMATION_CONFIG,
  estimatedImageAnimationCredits,
  imageAnimationModelForResolution,
  type ImageAnimationConfig,
} from "../shared/image-animation-config";
import {
  DEFAULT_IMAGE_GENERATION_CONFIG,
  IMAGE_ASPECT_RATIOS,
  IMAGE_MODELS,
  IMAGE_QUALITIES,
  IMAGE_RESOLUTIONS,
  estimatedImageCredits,
  type ImageGenerationConfig,
} from "../shared/image-generation-config";
import {
  DEFAULT_MOTION_VIDEO_CONFIG,
  MOTION_CHARACTER_ORIENTATIONS,
  MOTION_VIDEO_RESOLUTIONS,
  estimatedMotionCredits,
  type MotionVideoGenerationConfig,
} from "../shared/video-generation-config";
import { CanvasGenerationHistory } from "./CanvasGenerationHistory";
import { CanvasImageAnimationControl } from "./CanvasImageAnimationControl";
import { CanvasMotionTransferControl } from "./CanvasMotionTransferControl";
import { CanvasPromptMentions } from "./CanvasPromptMentions";
import { StudioSelect } from "./StudioSelect";

type Props = {
  projectId: string;
  node: CanvasNode;
  board: CanvasBoard;
  x: number;
  y: number;
  batchCount: number;
  sourceAssetId?: string;
  anchorConnected: boolean;
  dnaConnected: boolean;
  running: boolean;
  onChange: (patch: Partial<CanvasNode>) => void;
  onRunImage: () => void;
  onRunAnimation: () => void;
  onRunMotion: () => void;
  onBoard: (board: CanvasBoard) => void;
  onSaveLabel: (label: string) => void;
  onNotify: (message: string) => void;
  onClose: () => void;
};

function qualityLabel(value: string) {
  return value === "xhigh" ? "XHigh" : value === "max" ? "Max" : value[0].toUpperCase() + value.slice(1);
}

function movementLabel(value: ImageAnimationConfig["movement"]) {
  return value === "subtle" ? "Sutil" : value === "dynamic" ? "Dinâmico" : "Natural";
}

function orientationLabel(value: MotionVideoGenerationConfig["characterOrientation"]) {
  return value === "video" ? "Seguir vídeo" : "Seguir imagem";
}

function roleLabel(role: string) {
  const labels: Record<string, string> = {
    prompt: "Prompt",
    reference: "Referência",
    composition: "Composição",
    clothes: "Roupa",
    scene: "Cenário",
    face: "Rosto",
    body: "Corpo",
    identity: "Identidade",
    source: "Movimento",
    anchor: "Âncora",
    frame: "Frame",
    batch: "Lote",
    other: "Referência",
  };
  return labels[role] ?? role;
}

function MotionInputCard({ node, label }: { node?: CanvasNode; label: string }) {
  return <div className={`canvasMotionInputCard ${node ? "ready" : "empty"}`}>
    <span className="canvasMotionInputLabel">{label}</span>
    {node ? <>
      <div className="canvasMotionInputPreview">
        {node.assetMediaKind === "video" || node.kind === "result_video"
          ? <video src={node.assetUrl} poster={node.videoPosterUrl} muted playsInline preload="metadata" />
          : node.assetUrl
            ? <img src={node.assetUrl} alt="" />
            : <span>Sem preview</span>}
      </div>
      <div className="canvasMotionInputMeta"><strong>{node.title}</strong><small>{node.assetMediaKind === "video" || node.kind === "result_video" ? "Vídeo de movimento" : "Imagem âncora"}</small></div>
    </> : <div className="canvasMotionInputMissing">Conecte uma referência</div>}
  </div>;
}

export function CanvasContextInspector({
  projectId,
  node,
  board,
  x,
  y,
  batchCount,
  sourceAssetId,
  anchorConnected,
  dnaConnected,
  running,
  onChange,
  onRunImage,
  onRunAnimation,
  onRunMotion,
  onBoard,
  onSaveLabel,
  onNotify,
  onClose,
}: Props) {
  const [advanced, setAdvanced] = useState(false);

  const isImage = node.kind === "image";
  const isAnimation = node.kind === "video_animate";
  const isMotion = node.kind === "video_replicate";
  if (!isImage && !isAnimation && !isMotion) return null;

  const imageConfig = node.imageGenerationConfig ?? DEFAULT_IMAGE_GENERATION_CONFIG;
  const animationConfig = node.imageAnimationConfig ?? DEFAULT_IMAGE_ANIMATION_CONFIG;
  const motionConfig = node.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG;

  const sourceNode = useMemo(
    () => sourceAssetId ? board.nodes.find((candidate) => candidate.assetId === sourceAssetId) : undefined,
    [board.nodes, sourceAssetId],
  );
  const durationText = sourceNode?.stage?.match(/(\d+(?:\.\d+)?)s/)?.[1];
  const motionDuration = sourceNode?.videoDurationSeconds ?? (durationText ? Number(durationText) : null);
  const motionEstimate = motionDuration && Number.isFinite(motionDuration)
    ? estimatedMotionCredits(motionDuration, motionConfig.resolution)
    : null;

  const connectedRefs = useMemo(() => {
    const nodes = new Map(board.nodes.map((candidate) => [candidate.id, candidate]));
    return board.edges
      .filter((edge) => edge.target === node.id)
      .map((edge) => ({ edge, source: nodes.get(edge.source) }))
      .filter((item): item is { edge: (typeof board.edges)[number]; source: CanvasNode } => Boolean(item.source));
  }, [board.edges, board.nodes, node.id]);

  const motionAnchor = connectedRefs.find(({ edge, source }) => edge.role === "anchor" && (source.assetMediaKind === "image" || source.kind === "image" || source.kind === "result_image"))?.source;
  const motionSource = connectedRefs.find(({ edge, source }) => edge.role === "source" && (source.assetMediaKind === "video" || source.kind === "result_video"))?.source;

  const updateImageConfig = (patch: Partial<ImageGenerationConfig>) => {
    const resolution = patch.resolution ?? imageConfig.resolution;
    const aspectRatio = patch.aspectRatio ?? imageConfig.aspectRatio;
    onChange({
      imageGenerationConfig: {
        ...imageConfig,
        ...patch,
        resolution,
        aspectRatio: aspectRatio === "auto" && resolution !== "1K" ? "1:1" : aspectRatio,
      },
    });
  };

  const updateAnimationConfig = (patch: Partial<ImageAnimationConfig>) => {
    const resolution = patch.resolution ?? animationConfig.resolution;
    const next: ImageAnimationConfig = {
      ...animationConfig,
      ...patch,
      resolution,
      model: imageAnimationModelForResolution(resolution),
    };
    onChange({ imageAnimationConfig: next, videoDurationSeconds: next.durationSeconds });
  };

  const updateMotionConfig = (patch: Partial<MotionVideoGenerationConfig>) => {
    onChange({ videoGenerationConfig: { ...motionConfig, ...patch } });
  };

  const estimate = isImage
    ? estimatedImageCredits(imageConfig)
    : isAnimation
      ? estimatedImageAnimationCredits(animationConfig)
      : motionEstimate;

  const run = isImage ? onRunImage : isAnimation ? onRunAnimation : onRunMotion;
  const title = isImage ? "Imagem IA" : isAnimation ? "Animar imagem" : "Replicar movimento";
  const runLabel = running ? "Gerando…" : isMotion ? "Replicar" : isAnimation ? "Gerar vídeo" : "Gerar imagem";

  return <aside className="canvasContextInspector canvasComposerInspector" style={{ left: x, top: y }} onPointerDown={(event) => event.stopPropagation()} onWheelCapture={(event) => event.stopPropagation()}>
    <div className="canvasContextInspectorHead canvasComposerHead">
      <div><strong>{title}</strong><span>COMPOSER DA AÇÃO</span></div>
      <button type="button" onClick={onClose}>×</button>
    </div>

    <div className="canvasComposerMain">
      <CanvasPromptMentions node={node} board={board} onChange={onChange} />

      <div className="canvasComposerReferenceStrip" aria-label="Referências conectadas">
        {connectedRefs.length === 0 ? <span className="canvasComposerReferenceEmpty">Conecte imagem, vídeo ou DNA e use @ no prompt</span> : connectedRefs.map(({ edge, source }) => <span key={edge.id} className="canvasComposerReferenceChip" title={`${source.title} · ${roleLabel(edge.role)}`}>
          <b>@{source.title}</b><small>{roleLabel(edge.role)}</small>
        </span>)}
      </div>

      {isImage && <>
        <div className="canvasComposerQuickGrid">
          <label><span>Modelo</span><StudioSelect ariaLabel="Modelo de imagem" value={imageConfig.model} options={IMAGE_MODELS.map((value) => ({ value, label: value.endsWith("flare") ? "GPT 2.5 Flare" : "GPT 2.5 Sunburst" }))} onChange={(value) => updateImageConfig({ model: value as ImageGenerationConfig["model"] })} /></label>
          <label><span>Qualidade</span><StudioSelect ariaLabel="Qualidade" value={imageConfig.quality} options={IMAGE_QUALITIES.map((value) => ({ value, label: qualityLabel(value) }))} onChange={(value) => updateImageConfig({ quality: value as ImageGenerationConfig["quality"] })} /></label>
          <label><span>Resolução</span><StudioSelect ariaLabel="Resolução" value={imageConfig.resolution} options={IMAGE_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateImageConfig({ resolution: value as ImageGenerationConfig["resolution"] })} /></label>
          <label><span>Proporção</span><StudioSelect ariaLabel="Proporção" value={imageConfig.aspectRatio} options={IMAGE_ASPECT_RATIOS.filter((value) => value !== "auto" || imageConfig.resolution === "1K").map((value) => ({ value, label: value === "auto" ? "Automática" : value }))} onChange={(value) => updateImageConfig({ aspectRatio: value as ImageGenerationConfig["aspectRatio"] })} /></label>
        </div>
        <div className="canvasComposerPreservation">
          <span className="canvasComposerSectionLabel">Preservação</span>
          <div className="canvasComposerPreservationGrid">
            <label><span>Composição</span><StudioSelect ariaLabel="Composição" value={node.composition} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }]} onChange={(value) => onChange({ composition: value as CanvasNode["composition"] })} /></label>
            <label><span>Roupa</span><StudioSelect ariaLabel="Roupa" value={node.clothes} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }, { value: "replace", label: "Trocar" }]} onChange={(value) => onChange({ clothes: value as CanvasNode["clothes"] })} /></label>
            <label><span>Cenário</span><StudioSelect ariaLabel="Cenário" value={node.scene} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }, { value: "replace", label: "Trocar" }]} onChange={(value) => onChange({ scene: value as CanvasNode["scene"] })} /></label>
          </div>
        </div>
      </>}

      {isAnimation && <div className="canvasComposerQuickGrid">
        <label><span>Modelo</span><strong className="canvasComposerStaticValue">Kling 3.0 Turbo</strong></label>
        <label><span>Resolução</span><StudioSelect ariaLabel="Resolução da animação" value={animationConfig.resolution} options={[{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }]} onChange={(value) => updateAnimationConfig({ resolution: value as ImageAnimationConfig["resolution"] })} /></label>
        <label><span>Duração</span><StudioSelect ariaLabel="Duração da animação" value={String(animationConfig.durationSeconds)} options={Array.from({ length: 13 }, (_, index) => index + 3).map((value) => ({ value: String(value), label: `${value}s` }))} onChange={(value) => updateAnimationConfig({ durationSeconds: Number(value) })} /></label>
        <label><span>Movimento</span><StudioSelect ariaLabel="Movimento" value={animationConfig.movement} options={[{ value: "subtle", label: "Sutil" }, { value: "natural", label: "Natural" }, { value: "dynamic", label: "Dinâmico" }]} onChange={(value) => updateAnimationConfig({ movement: value as ImageAnimationConfig["movement"] })} /></label>
      </div>}

      {isMotion && <>
        <div className="canvasMotionInputs" aria-label="Entradas do Motion Control">
          <MotionInputCard node={motionAnchor} label="Imagem de referência" />
          <MotionInputCard node={motionSource} label="Vídeo de movimento" />
        </div>
        <div className="canvasComposerQuickGrid motion">
          <label><span>Modelo</span><strong className="canvasComposerStaticValue">Kling 3.0 Motion Control</strong></label>
          <label><span>Resolução</span><StudioSelect ariaLabel="Resolução do Motion Transfer" value={motionConfig.resolution} options={MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateMotionConfig({ resolution: value as MotionVideoGenerationConfig["resolution"] })} /></label>
          <label><span>Character Orientation</span><StudioSelect ariaLabel="Orientação" value={motionConfig.characterOrientation} options={MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "video" ? "Seguir vídeo" : "Seguir imagem" }))} onChange={(value) => updateMotionConfig({ characterOrientation: value as MotionVideoGenerationConfig["characterOrientation"] })} /></label>
          <label><span>Status</span><strong className={`canvasComposerStaticValue ${motionSource && motionAnchor ? "ready" : "warning"}`}>{motionSource && motionAnchor ? "Imagem + vídeo prontos" : "Conexões pendentes"}</strong></label>
        </div>
      </>}

      <div className="canvasComposerBadges">
        {isAnimation && <span>{movementLabel(animationConfig.movement)}</span>}
        {isMotion && <span>{orientationLabel(motionConfig.characterOrientation)}</span>}
        {dnaConnected && <span>DNA MAJU ✓</span>}
        {batchCount > 0 && isImage && <span>Lote · {batchCount}</span>}
      </div>

      <div className="canvasComposerFooter">
        <div><span>Custo estimado</span><strong>{estimate == null ? "—" : `≈ ${estimate.toFixed(2).replace(".", ",")} créditos`}</strong></div>
        <button className="canvasComposerRun" type="button" disabled={running} onClick={() => void run()}>{runLabel}</button>
      </div>
    </div>

    <button className="canvasInspectorMore canvasComposerAdvancedToggle" type="button" onClick={() => setAdvanced((current) => !current)}>{advanced ? "Ocultar ajustes avançados" : "Ajustes avançados"}</button>

    {advanced && <div className="canvasInspectorAdvanced canvasComposerAdvanced">
      {isAnimation && <CanvasImageAnimationControl projectId={projectId} node={node} board={board} sourceAssetId={sourceAssetId} onChange={onChange} onBoard={onBoard} onSaveLabel={onSaveLabel} onNotify={onNotify} />}
      {isMotion && <CanvasMotionTransferControl projectId={projectId} node={node} board={board} sourceAssetId={sourceAssetId} anchorConnected={anchorConnected} dnaConnected={dnaConnected} onChange={onChange} onBoard={onBoard} onSaveLabel={onSaveLabel} onNotify={onNotify} />}
      {isImage && <div className="canvasInspectorAdvancedNote">Use as conexões do Canvas para Referência, Composição, Roupa, Cenário, Identidade e Lote.</div>}
    </div>}

    <CanvasGenerationHistory projectId={projectId} sourceNodeId={node.id} refreshKey={`${node.runId ?? ""}:${node.runStatus ?? ""}`} />
  </aside>;
}
