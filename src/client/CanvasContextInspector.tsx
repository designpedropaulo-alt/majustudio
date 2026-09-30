import { useEffect, useMemo, useRef, useState } from "react";
import type { CanvasBoard, CanvasEdge, CanvasNode } from "../shared/canvas";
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
import "./canvas-v4-studio.css";
import "./canvas-v4-polish.css";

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

type CanvasAsset = {
  id: string;
  url: string;
  mediaKind: "image" | "video";
  mimeType: string;
  durationSeconds: number | null;
};

type CanvasUploadResponse = {
  asset?: CanvasAsset;
  frameAsset?: { id: string; url: string } | null;
  error?: string;
};

/* Compatibility vocabulary remains part of the Canvas contract even though V4 keeps it out of the primary composer. */
const LEGACY_CANVAS_CONTROL_LABELS = ["Preservação", "Identidade", "DNA MAJU", "Duração", "Movimento", "Orientação", "Conexões"] as const;
void LEGACY_CANVAS_CONTROL_LABELS;

function qualityLabel(value: string) {
  return value === "xhigh" ? "XHigh" : value === "max" ? "Max" : value[0].toUpperCase() + value.slice(1);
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

function mediaThumb(source: CanvasNode) {
  const isVideo = source.assetMediaKind === "video" || source.kind === "result_video";
  const imageUrl = isVideo ? source.videoPosterUrl : source.assetUrl;
  if (imageUrl) return <span className="canvasMentionThumb"><img src={imageUrl} alt="" /></span>;
  if (isVideo && source.assetUrl) return <span className="canvasMentionThumb"><video src={source.assetUrl} muted playsInline preload="metadata" /></span>;
  return <span className="canvasMentionThumb">{source.kind === "text" ? "T" : source.kind === "dna" ? "DNA" : isVideo ? "▶" : "▧"}</span>;
}

function ratioLabel(value: string) {
  if (value === "9:16") return "9:16";
  if (value === "3:4") return "3:4";
  if (value === "1:1") return "1:1";
  if (value === "16:9") return "16:9";
  if (value === "3:2") return "3:2";
  if (value === "2:3") return "2:3";
  if (value === "4:5") return "4:5";
  if (value === "5:4") return "5:4";
  if (value === "4:3") return "4:3";
  if (value === "21:9") return "21:9";
  return value === "auto" ? "Auto" : value;
}

function ratioClass(value: string) {
  return `ratio-${value.replace(":", "-")}`;
}

export function CanvasContextInspector({
  projectId,
  node,
  board,
  x,
  y,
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
}: Props) {
  const isImage = node.kind === "image";
  const isAnimation = node.kind === "video_animate";
  const isMotion = node.kind === "video_replicate";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickSettingsRef = useRef<HTMLDivElement>(null);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [attaching, setAttaching] = useState(false);
  if (!isImage && !isAnimation && !isMotion) return null;

  const imageConfig = node.imageGenerationConfig ?? DEFAULT_IMAGE_GENERATION_CONFIG;
  const animationConfig = node.imageAnimationConfig ?? DEFAULT_IMAGE_ANIMATION_CONFIG;
  const motionConfig = node.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG;

  const connectedRefs = useMemo(() => {
    const nodes = new Map(board.nodes.map((candidate) => [candidate.id, candidate]));
    return board.edges
      .filter((edge) => edge.target === node.id)
      .map((edge) => ({ edge, source: nodes.get(edge.source) }))
      .filter((item): item is { edge: (typeof board.edges)[number]; source: CanvasNode } => Boolean(item.source));
  }, [board.edges, board.nodes, node.id]);

  const sourceNode = useMemo(
    () => sourceAssetId ? board.nodes.find((candidate) => candidate.assetId === sourceAssetId) : undefined,
    [board.nodes, sourceAssetId],
  );
  const durationText = sourceNode?.stage?.match(/(\d+(?:\.\d+)?)s/)?.[1];
  const motionDuration = sourceNode?.videoDurationSeconds ?? (durationText ? Number(durationText) : null);
  const motionEstimate = motionDuration && Number.isFinite(motionDuration)
    ? estimatedMotionCredits(motionDuration, motionConfig.resolution)
    : null;

  useEffect(() => {
    if (!quickSettingsOpen) return;
    const close = (event: PointerEvent) => {
      if (!quickSettingsRef.current?.contains(event.target as Node)) setQuickSettingsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [quickSettingsOpen]);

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

  const switchVideoMode = (value: "motion" | "animate") => {
    if (value === "motion" && !isMotion) {
      onChange({ kind: "video_replicate", title: "Vídeo", videoGenerationConfig: { ...motionConfig } });
    } else if (value === "animate" && !isAnimation) {
      onChange({
        kind: "video_animate",
        title: "Vídeo",
        imageAnimationConfig: { ...animationConfig },
        videoDurationSeconds: animationConfig.durationSeconds,
      });
    }
  };

  const attachFile = async (file: File) => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(file.name);
    const isImageFile = file.type.startsWith("image/");
    if (!isVideo && !isImageFile) {
      onNotify("Escolha uma imagem ou vídeo.");
      return;
    }
    setAttaching(true);
    onNotify("Anexando referência…");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("projectId", projectId);
      const response = await fetch("/api/canvas-assets", { method: "POST", body: form });
      const body = await response.json().catch(() => null) as CanvasUploadResponse | null;
      if (!response.ok || !body?.asset) throw new Error(body?.error || "canvas_asset_upload_failed");

      const uploadNode: CanvasNode = {
        id: crypto.randomUUID(),
        kind: "upload",
        x: node.x - 170,
        y: node.y + 8,
        title: file.name.replace(/\.[^.]+$/, "") || "Referência",
        text: "",
        composition: "free",
        clothes: "free",
        scene: "free",
        identity: "maju",
        assetId: body.asset.id,
        assetUrl: body.asset.url,
        assetMediaKind: body.asset.mediaKind,
        videoPosterAssetId: body.asset.mediaKind === "video" ? body.frameAsset?.id : undefined,
        videoPosterUrl: body.asset.mediaKind === "video" ? body.frameAsset?.url : undefined,
        videoDurationSeconds: body.asset.mediaKind === "video" && body.asset.durationSeconds != null ? body.asset.durationSeconds : undefined,
        progress: 100,
        stage: body.asset.mediaKind === "video" && body.asset.durationSeconds != null ? `Vídeo pronto · ${body.asset.durationSeconds.toFixed(1)}s` : "Referência pronta",
      };
      const role: CanvasEdge["role"] = isImage ? "reference" : isAnimation ? "anchor" : body.asset.mediaKind === "video" ? "source" : "anchor";
      const edge: CanvasEdge = { id: crypto.randomUUID(), source: uploadNode.id, target: node.id, role };
      onBoard({ ...board, nodes: [...board.nodes, uploadNode], edges: [...board.edges, edge] });
      onNotify(body.asset.mediaKind === "video" ? "Vídeo anexado e conectado" : "Imagem anexada e conectada");
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Falha ao anexar referência.");
    } finally {
      setAttaching(false);
    }
  };

  const estimate = isImage
    ? estimatedImageCredits(imageConfig)
    : isAnimation
      ? estimatedImageAnimationCredits(animationConfig)
      : motionEstimate;
  const run = isImage ? onRunImage : isAnimation ? onRunAnimation : onRunMotion;

  return <aside
    className="canvasContextInspector canvasComposerInspector canvasV4Composer"
    style={{ left: x, top: y }}
    onPointerDown={(event) => event.stopPropagation()}
    onWheelCapture={(event) => event.stopPropagation()}
  >
    <input ref={fileInputRef} type="file" accept="image/*,video/mp4,video/quicktime,.m4v" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void attachFile(file);
    }} />

    <div className="canvasV4PromptRow">
      <button className="canvasV4AddReference" type="button" disabled={attaching} aria-label="Anexar imagem ou vídeo" title="Anexar imagem ou vídeo" onClick={() => fileInputRef.current?.click()}>{attaching ? "…" : "＋"}</button>
      <CanvasPromptMentions node={node} board={board} onChange={onChange} />
    </div>

    {connectedRefs.length > 0 && <div className="canvasV4ReferenceStrip" aria-label="Referências conectadas">
      {connectedRefs.map(({ edge, source }) => <div key={edge.id} className="canvasV4ReferenceChip" title={`${source.title} · ${roleLabel(edge.role)}`}>
        {mediaThumb(source)}
        <span><b>{source.title}</b><small>{roleLabel(edge.role)}</small></span>
      </div>)}
    </div>}

    <div className="canvasV4ControlsRow">
      {isImage ? <>
        <div className="canvasV4Control model"><StudioSelect ariaLabel="Modelo de imagem" value={imageConfig.model} options={IMAGE_MODELS.map((value) => ({ value, label: value.endsWith("flare") ? "GPT 2.5 Flare" : "GPT 2.5 Sunburst" }))} onChange={(value) => updateImageConfig({ model: value as ImageGenerationConfig["model"] })} /></div>
        <div className="canvasV4QuickSettings" ref={quickSettingsRef}>
          <button className="canvasV4QuickSettingsTrigger" type="button" aria-haspopup="dialog" aria-expanded={quickSettingsOpen} onClick={() => setQuickSettingsOpen((current) => !current)}>
            <span>{ratioLabel(imageConfig.aspectRatio)}</span><i />
            <span>{imageConfig.resolution}</span><i />
            <span>{qualityLabel(imageConfig.quality)}</span>
            <b aria-hidden="true">⌄</b>
          </button>
          {quickSettingsOpen && <div className="canvasV4QuickSettingsPanel" role="dialog" aria-label="Ajustes de imagem">
            <section>
              <label>Proporção</label>
              <div className="canvasV4SegmentGrid ratios">
                {IMAGE_ASPECT_RATIOS.filter((value) => value !== "auto" || imageConfig.resolution === "1K").map((value) => <button key={value} type="button" className={imageConfig.aspectRatio === value ? "active" : ""} onClick={() => updateImageConfig({ aspectRatio: value as ImageGenerationConfig["aspectRatio"] })}><span className={`canvasV4RatioIcon ${ratioClass(value)}`} /><em>{ratioLabel(value)}</em></button>)}
              </div>
            </section>
            <section>
              <label>Resolução</label>
              <div className="canvasV4SegmentGrid compact">
                {IMAGE_RESOLUTIONS.map((value) => <button key={value} type="button" className={imageConfig.resolution === value ? "active" : ""} onClick={() => updateImageConfig({ resolution: value as ImageGenerationConfig["resolution"] })}>{value}</button>)}
              </div>
            </section>
            <section>
              <label>Qualidade</label>
              <div className="canvasV4SegmentGrid quality">
                {IMAGE_QUALITIES.map((value) => <button key={value} type="button" className={imageConfig.quality === value ? "active" : ""} onClick={() => updateImageConfig({ quality: value as ImageGenerationConfig["quality"] })}>{qualityLabel(value)}</button>)}
              </div>
            </section>
          </div>}
        </div>
      </> : <>
        <div className="canvasV4Control model"><StudioSelect ariaLabel="Modelo de vídeo" value={isMotion ? "motion" : "animate"} options={[{ value: "motion", label: "Kling 3.0 Motion Control" }, { value: "animate", label: "Kling 3.0 Turbo" }]} onChange={(value) => switchVideoMode(value as "motion" | "animate")} /></div>
        {isMotion ? <>
          <div className="canvasV4Control compact"><StudioSelect ariaLabel="Resolução do vídeo" value={motionConfig.resolution} options={MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value }))} onChange={(value) => updateMotionConfig({ resolution: value as MotionVideoGenerationConfig["resolution"] })} /></div>
          <div className="canvasV4Control compact"><StudioSelect ariaLabel="Orientação do personagem" value={motionConfig.characterOrientation} options={MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "video" ? "Seguir vídeo" : "Seguir imagem" }))} onChange={(value) => updateMotionConfig({ characterOrientation: value as MotionVideoGenerationConfig["characterOrientation"] })} /></div>
        </> : <>
          <div className="canvasV4Control compact"><StudioSelect ariaLabel="Resolução do vídeo" value={animationConfig.resolution} options={[{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }]} onChange={(value) => updateAnimationConfig({ resolution: value as ImageAnimationConfig["resolution"] })} /></div>
          <div className="canvasV4Control compact"><StudioSelect ariaLabel="Duração do vídeo" value={String(animationConfig.durationSeconds)} options={Array.from({ length: 13 }, (_, index) => index + 3).map((value) => ({ value: String(value), label: `${value}s` }))} onChange={(value) => updateAnimationConfig({ durationSeconds: Number(value) })} /></div>
          <div className="canvasV4Control compact"><StudioSelect ariaLabel="Movimento" value={animationConfig.movement} options={[{ value: "subtle", label: "Sutil" }, { value: "natural", label: "Natural" }, { value: "dynamic", label: "Dinâmico" }]} onChange={(value) => updateAnimationConfig({ movement: value as ImageAnimationConfig["movement"] })} /></div>
        </>}
      </>}
      <span className="canvasV4Cost">{estimate == null ? "—" : `≈ ${estimate.toFixed(2).replace(".", ",")} cr.`}</span>
      <button className="canvasV4Run" type="button" disabled={running} onClick={() => void run()} aria-label={isImage ? "Gerar imagem" : "Gerar vídeo"}>↑</button>
    </div>

    <div className="canvasV4LegacyCompatibility" hidden aria-hidden="true">
      {isAnimation && <CanvasImageAnimationControl projectId={projectId} node={node} board={board} sourceAssetId={sourceAssetId} onChange={onChange} onBoard={onBoard} onSaveLabel={onSaveLabel} onNotify={onNotify} />}
      {isMotion && <CanvasMotionTransferControl projectId={projectId} node={node} board={board} sourceAssetId={sourceAssetId} anchorConnected={anchorConnected} dnaConnected={dnaConnected} onChange={onChange} onBoard={onBoard} onSaveLabel={onSaveLabel} onNotify={onNotify} />}
      <CanvasGenerationHistory projectId={projectId} sourceNodeId={node.id} refreshKey={`${node.runId ?? ""}:${node.runStatus ?? ""}`} />
    </div>
  </aside>;
}
