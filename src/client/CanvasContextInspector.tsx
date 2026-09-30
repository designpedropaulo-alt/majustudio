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
import { StudioSelect } from "./StudioSelect";

type InspectorSection =
  | "model"
  | "quality"
  | "resolution"
  | "ratio"
  | "preservation"
  | "identity"
  | "prompt"
  | "duration"
  | "movement"
  | "orientation"
  | "connections"
  | null;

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
  const [section, setSection] = useState<InspectorSection>(null);
  const [advanced, setAdvanced] = useState(false);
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

  const toggleSection = (next: InspectorSection) => setSection((current) => current === next ? null : next);

  const imageRows = <>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("model")}><span>Modelo</span><strong>{imageConfig.model.endsWith("flare") ? "GPT 2.5 Flare" : "GPT 2.5 Sunburst"}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("quality")}><span>Qualidade</span><strong>{qualityLabel(imageConfig.quality)}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("resolution")}><span>Resolução</span><strong>{imageConfig.resolution}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("ratio")}><span>Proporção</span><strong>{imageConfig.aspectRatio === "auto" ? "Automática" : imageConfig.aspectRatio}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("preservation")}><span>Preservação</span><strong>{[node.composition, node.clothes, node.scene].filter((value) => value === "preserve").length} ativos</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("identity")}><span>Identidade</span><strong>{dnaConnected ? "DNA MAJU ✓" : "Livre"}</strong><i>›</i></button>
  </>;

  const animationRows = <>
    <div className="canvasInspectorRow static"><span>Modelo</span><strong>{animationConfig.resolution === "1080p" ? "Kling 3.0 Turbo Pro" : "Kling 3.0 Turbo"}</strong></div>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("resolution")}><span>Resolução</span><strong>{animationConfig.resolution}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("duration")}><span>Duração</span><strong>{animationConfig.durationSeconds}s</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("movement")}><span>Movimento</span><strong>{movementLabel(animationConfig.movement)}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("connections")}><span>Fonte</span><strong>{sourceAssetId ? "Imagem ✓" : "Conectar imagem"}</strong><i>›</i></button>
  </>;

  const motionRows = <>
    <div className="canvasInspectorRow static"><span>Modelo</span><strong>Kling 3.0 Motion Control</strong></div>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("resolution")}><span>Resolução</span><strong>{motionConfig.resolution}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("orientation")}><span>Orientação</span><strong>{orientationLabel(motionConfig.characterOrientation)}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("connections")}><span>Conexões</span><strong>{sourceAssetId && anchorConnected ? "2 prontas" : "Incompletas"}</strong><i>›</i></button>
    <button className="canvasInspectorRow" type="button" onClick={() => toggleSection("identity")}><span>Identidade</span><strong>{dnaConnected ? "DNA MAJU ✓" : "Âncora"}</strong><i>›</i></button>
  </>;

  const renderPopover = () => {
    if (!section) return null;
    if (section === "prompt") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Direção</div><textarea className="canvasTextarea compact" value={node.text} placeholder="Descreva a direção criativa..." onChange={(event) => onChange({ text: event.target.value })} /></div>;
    }
    if (section === "preservation") {
      return <div className="canvasInspectorPopover wide"><div className="canvasInspectorPopoverTitle">Preservação</div><div className="canvasInspectorSetting"><span>Composição</span><StudioSelect ariaLabel="Composição" value={node.composition} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }]} onChange={(value) => onChange({ composition: value as CanvasNode["composition"] })} /></div><div className="canvasInspectorSetting"><span>Roupa</span><StudioSelect ariaLabel="Roupa" value={node.clothes} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }, { value: "replace", label: "Trocar" }]} onChange={(value) => onChange({ clothes: value as CanvasNode["clothes"] })} /></div><div className="canvasInspectorSetting"><span>Cenário</span><StudioSelect ariaLabel="Cenário" value={node.scene} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }, { value: "replace", label: "Trocar" }]} onChange={(value) => onChange({ scene: value as CanvasNode["scene"] })} /></div></div>;
    }
    if (section === "identity") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Identidade</div><div className="canvasInspectorConnectionState"><i className={dnaConnected ? "ready" : ""} />{dnaConnected ? "DNA MAJU conectado" : "Conecte o DNA MAJU para travar a identidade"}</div></div>;
    }
    if (section === "connections") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Conexões</div>{node.kind === "video_replicate" ? <><div className="canvasInspectorConnectionState"><i className={sourceAssetId ? "ready" : ""} />Vídeo fonte {sourceAssetId ? "conectado" : "pendente"}</div><div className="canvasInspectorConnectionState"><i className={anchorConnected ? "ready" : ""} />Imagem âncora {anchorConnected ? "conectada" : "pendente"}</div><div className="canvasInspectorConnectionState"><i className={dnaConnected ? "ready" : ""} />DNA MAJU {dnaConnected ? "conectado" : "opcional"}</div></> : <div className="canvasInspectorConnectionState"><i className={sourceAssetId ? "ready" : ""} />Imagem fonte {sourceAssetId ? "conectada" : "pendente"}</div>}</div>;
    }
    if (section === "model") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Modelo</div><StudioSelect ariaLabel="Modelo de imagem" value={imageConfig.model} options={IMAGE_MODELS.map((value) => ({ value, label: value.endsWith("flare") ? "GPT Image 2.5 Flare" : "GPT Image 2.5 Sunburst" }))} onChange={(value) => updateImageConfig({ model: value as ImageGenerationConfig["model"] })} /></div>;
    }
    if (section === "quality") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Qualidade</div><StudioSelect ariaLabel="Qualidade" value={imageConfig.quality} options={IMAGE_QUALITIES.map((value) => ({ value, label: qualityLabel(value) }))} onChange={(value) => updateImageConfig({ quality: value as ImageGenerationConfig["quality"] })} /></div>;
    }
    if (section === "ratio") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Proporção</div><StudioSelect ariaLabel="Proporção" value={imageConfig.aspectRatio} options={IMAGE_ASPECT_RATIOS.filter((value) => value !== "auto" || imageConfig.resolution === "1K").map((value) => ({ value, label: value === "auto" ? "Automática" : value }))} onChange={(value) => updateImageConfig({ aspectRatio: value as ImageGenerationConfig["aspectRatio"] })} /></div>;
    }
    if (section === "resolution") {
      if (node.kind === "image") return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Resolução</div><StudioSelect ariaLabel="Resolução" value={imageConfig.resolution} options={IMAGE_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateImageConfig({ resolution: value as ImageGenerationConfig["resolution"] })} /></div>;
      if (node.kind === "video_animate") return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Resolução</div><StudioSelect ariaLabel="Resolução da animação" value={animationConfig.resolution} options={[{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }]} onChange={(value) => updateAnimationConfig({ resolution: value as ImageAnimationConfig["resolution"] })} /></div>;
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Resolução</div><StudioSelect ariaLabel="Resolução do Motion Transfer" value={motionConfig.resolution} options={MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateMotionConfig({ resolution: value as MotionVideoGenerationConfig["resolution"] })} /></div>;
    }
    if (section === "duration") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Duração</div><StudioSelect ariaLabel="Duração da animação" value={String(animationConfig.durationSeconds)} options={Array.from({ length: 13 }, (_, index) => index + 3).map((value) => ({ value: String(value), label: `${value}s` }))} onChange={(value) => updateAnimationConfig({ durationSeconds: Number(value) })} /></div>;
    }
    if (section === "movement") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Movimento</div><StudioSelect ariaLabel="Movimento" value={animationConfig.movement} options={[{ value: "subtle", label: "Sutil" }, { value: "natural", label: "Natural" }, { value: "dynamic", label: "Dinâmico" }]} onChange={(value) => updateAnimationConfig({ movement: value as ImageAnimationConfig["movement"] })} /></div>;
    }
    if (section === "orientation") {
      return <div className="canvasInspectorPopover"><div className="canvasInspectorPopoverTitle">Orientação</div><StudioSelect ariaLabel="Orientação" value={motionConfig.characterOrientation} options={MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "video" ? "Seguir vídeo · até 30s" : "Seguir imagem · até 10s" }))} onChange={(value) => updateMotionConfig({ characterOrientation: value as MotionVideoGenerationConfig["characterOrientation"] })} /></div>;
    }
    return null;
  };

  const isImage = node.kind === "image";
  const isAnimation = node.kind === "video_animate";
  const isMotion = node.kind === "video_replicate";
  if (!isImage && !isAnimation && !isMotion) return null;

  const estimate = isImage
    ? estimatedImageCredits(imageConfig)
    : isAnimation
      ? estimatedImageAnimationCredits(animationConfig)
      : motionEstimate;

  const run = isImage ? onRunImage : isAnimation ? onRunAnimation : onRunMotion;
  const title = isImage ? "Imagem IA" : isAnimation ? "Animar imagem" : "Replicar movimento";

  return <aside className="canvasContextInspector" style={{ left: x, top: y }} onPointerDown={(event) => event.stopPropagation()}>
    <div className="canvasContextInspectorHead"><div><strong>{title}</strong><span>ajustes</span></div><button type="button" onClick={onClose}>×</button></div>
    <div className="canvasInspectorRows">{isImage ? imageRows : isAnimation ? animationRows : motionRows}</div>
    <button className="canvasInspectorPrompt" type="button" onClick={() => toggleSection("prompt")}><span>DIREÇÃO</span><strong>{node.text.trim() || (isImage ? "Descreva a imagem..." : "Descreva o movimento...")}</strong></button>
    {batchCount > 0 && isImage && <div className="canvasInspectorBatch">Modo em massa · {batchCount} referências</div>}
    <div className="canvasInspectorFooter"><span>{estimate == null ? "Conecte a fonte para estimar" : `≈ ${estimate.toFixed(2).replace(".", ",")} créditos`}</span><button type="button" disabled={running} onClick={() => void run()}>{running ? "Gerando…" : isMotion ? "Replicar" : "Gerar"}</button></div>
    <CanvasGenerationHistory projectId={projectId} sourceNodeId={node.id} refreshKey={`${node.runId ?? ""}:${node.runStatus ?? ""}`} />
    <button className="canvasInspectorMore" type="button" onClick={() => setAdvanced((current) => !current)}>{advanced ? "Ocultar ajustes avançados" : "Mais ajustes"}</button>
    {renderPopover()}
    {advanced && <div className="canvasInspectorAdvanced">
      {isAnimation && <CanvasImageAnimationControl projectId={projectId} node={node} board={board} sourceAssetId={sourceAssetId} onChange={onChange} onBoard={onBoard} onSaveLabel={onSaveLabel} onNotify={onNotify} />}
      {isMotion && <CanvasMotionTransferControl projectId={projectId} node={node} board={board} sourceAssetId={sourceAssetId} anchorConnected={anchorConnected} dnaConnected={dnaConnected} onChange={onChange} onBoard={onBoard} onSaveLabel={onSaveLabel} onNotify={onNotify} />}
      {isImage && <div className="canvasInspectorAdvancedNote">Os controles principais já estão acima. Use as conexões do Canvas para Prompt, Referência, Composição, Roupa, Cenário, Identidade e Lote.</div>}
    </div>}
  </aside>;
}
