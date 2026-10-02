import { useMemo, useState } from "react";
import {
  estimatedImageCredits,
  type ImageAspectRatio,
  type ImageGenerationConfig,
  type ImageModel,
  type ImageResolution,
} from "../../shared/image-generation-config";
import { executeMainComposerImageBatch } from "./canvas-main-composer-generation";
import "./canvas-main-composer.css";

type ComposerMode = "image" | "video";
type Quantity = 1 | 2 | 3 | 4;
type ComposerImageRatio = Extract<ImageAspectRatio, "1:1" | "4:5" | "9:16" | "16:9">;

type ImageSettings = {
  model: ImageModel;
  resolution: ImageResolution;
  ratio: ComposerImageRatio;
  quantity: Quantity;
};

type VideoSettings = {
  model: "Kling 3.0 Turbo" | "Kling 3.0";
  resolution: "720p" | "1080p";
  ratio: "9:16" | "16:9" | "1:1";
  duration: 5 | 8 | 10;
  quantity: Quantity;
};

type Props = {
  projectId: string;
  onCanvasReserved: () => void | Promise<void>;
  onCanvasChanged: () => void;
  onBusyChange: (busy: boolean) => void;
};

const DEFAULT_IMAGE: ImageSettings = {
  model: "gpt-image-2.5-sunburst",
  resolution: "1K",
  ratio: "4:5",
  quantity: 1,
};

const DEFAULT_VIDEO: VideoSettings = {
  model: "Kling 3.0 Turbo",
  resolution: "720p",
  ratio: "9:16",
  duration: 8,
  quantity: 1,
};

function openCanvasLibrary() {
  const trigger = document.querySelector<HTMLButtonElement>(".canvasPaletteTrigger");
  trigger?.click();
}

function imageModelLabel(model: ImageModel) {
  return model === "gpt-image-2.5-sunburst" ? "GPT 2.5 Sunburst" : "GPT 2.5 Flare";
}

function formatCredits(value: number) {
  return value.toFixed(2).replace(".", ",");
}

export function CanvasMainComposer({ projectId, onCanvasReserved, onCanvasChanged, onBusyChange }: Props) {
  const [mode, setMode] = useState<ComposerMode>("image");
  const [prompt, setPrompt] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [image, setImage] = useState<ImageSettings>(DEFAULT_IMAGE);
  const [video, setVideo] = useState<VideoSettings>(DEFAULT_VIDEO);
  const [running, setRunning] = useState(false);
  const [runLabel, setRunLabel] = useState("");
  const [error, setError] = useState("");

  const imageConfig = useMemo<ImageGenerationConfig>(() => ({
    model: image.model,
    quality: "medium",
    resolution: image.resolution,
    aspectRatio: image.ratio,
  }), [image.model, image.ratio, image.resolution]);

  const imageCredits = useMemo(
    () => estimatedImageCredits(imageConfig) * image.quantity,
    [image.quantity, imageConfig],
  );

  const summary = useMemo(() => {
    if (mode === "image") return `Imagem · ${image.resolution} · ${image.ratio} · x${image.quantity} · ≈ ${formatCredits(imageCredits)} cr`;
    return `Vídeo · ${video.resolution} · ${video.duration}s · ${video.ratio} · x${video.quantity}`;
  }, [image.quantity, image.ratio, image.resolution, imageCredits, mode, video]);

  const runImage = async () => {
    if (running || !prompt.trim() || mode !== "image") return;
    setRunning(true);
    setError("");
    setSettingsOpen(false);
    setRunLabel("Preparando…");
    onBusyChange(true);
    try {
      await executeMainComposerImageBatch({
        projectId,
        prompt,
        config: imageConfig,
        quantity: image.quantity,
        onReserved: async () => {
          await onCanvasReserved();
        },
        onStatus: ({ variation, quantity, status }) => {
          const prefix = quantity > 1 ? `${variation}/${quantity} · ` : "";
          setRunLabel(`${prefix}${status.stage}`);
        },
      });
      setPrompt("");
      setRunLabel(image.quantity > 1 ? `${image.quantity} variações concluídas` : "Concluído");
      onCanvasChanged();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Erro na geração";
      setError(message);
      setRunLabel("");
      onCanvasChanged();
    } finally {
      setRunning(false);
      onBusyChange(false);
    }
  };

  const submitDisabled = running || !prompt.trim() || mode !== "image";
  const submitTitle = mode === "video"
    ? "Texto → vídeo ainda não possui rota de geração no backend atual"
    : !prompt.trim()
      ? "Digite um prompt para gerar"
      : running ? "Geração em andamento" : "Gerar imagem";

  return (
    <section className={`canvasMainComposer ${running ? "running" : ""}`} aria-label="Composer principal do Canvas" onPointerDown={(event) => event.stopPropagation()}>
      {settingsOpen && (
        <div className="canvasMainComposerSettings" role="dialog" aria-label="Configurações da geração">
          <div className="canvasMainComposerModeSwitch" role="group" aria-label="Tipo de geração">
            <button className={mode === "image" ? "active" : ""} type="button" onClick={() => setMode("image")}>Imagem</button>
            <button className={mode === "video" ? "active" : ""} type="button" onClick={() => setMode("video")}>Vídeo</button>
          </div>

          {mode === "image" ? (
            <div className="canvasMainComposerSettingsGrid">
              <label><span>Modelo</span><select value={image.model} onChange={(event) => setImage((current) => ({ ...current, model: event.target.value as ImageModel }))}><option value="gpt-image-2.5-sunburst">GPT 2.5 Sunburst</option><option value="gpt-image-2.5-flare">GPT 2.5 Flare</option></select></label>
              <label><span>Resolução</span><select value={image.resolution} onChange={(event) => setImage((current) => ({ ...current, resolution: event.target.value as ImageResolution }))}><option value="1K">1K</option><option value="2K">2K</option><option value="4K">4K</option></select></label>
              <label><span>Proporção</span><select value={image.ratio} onChange={(event) => setImage((current) => ({ ...current, ratio: event.target.value as ComposerImageRatio }))}><option>1:1</option><option>4:5</option><option>9:16</option><option>16:9</option></select></label>
              <label><span>Variações</span><select value={image.quantity} onChange={(event) => setImage((current) => ({ ...current, quantity: Number(event.target.value) as Quantity }))}><option value="1">x1</option><option value="2">x2</option><option value="3">x3</option><option value="4">x4</option></select></label>
              <div className="canvasMainComposerCreditEstimate"><span>Estimativa</span><strong>{imageModelLabel(image.model)} · medium · ≈ {formatCredits(imageCredits)} créditos</strong></div>
            </div>
          ) : (
            <div className="canvasMainComposerSettingsGrid">
              <label><span>Modelo</span><select value={video.model} onChange={(event) => setVideo((current) => ({ ...current, model: event.target.value as VideoSettings["model"] }))}><option>Kling 3.0 Turbo</option><option>Kling 3.0</option></select></label>
              <label><span>Resolução</span><select value={video.resolution} onChange={(event) => setVideo((current) => ({ ...current, resolution: event.target.value as VideoSettings["resolution"] }))}><option>720p</option><option>1080p</option></select></label>
              <label><span>Proporção</span><select value={video.ratio} onChange={(event) => setVideo((current) => ({ ...current, ratio: event.target.value as VideoSettings["ratio"] }))}><option>9:16</option><option>16:9</option><option>1:1</option></select></label>
              <label><span>Duração</span><select value={video.duration} onChange={(event) => setVideo((current) => ({ ...current, duration: Number(event.target.value) as VideoSettings["duration"] }))}><option value="5">5s</option><option value="8">8s</option><option value="10">10s</option></select></label>
              <label><span>Variações</span><select value={video.quantity} onChange={(event) => setVideo((current) => ({ ...current, quantity: Number(event.target.value) as Quantity }))}><option value="1">x1</option><option value="2">x2</option><option value="3">x3</option><option value="4">x4</option></select></label>
              <div className="canvasMainComposerVideoNotice"><span>Vídeo</span><strong>Configuração visual pronta. A rota texto → vídeo ainda não existe no backend atual.</strong></div>
            </div>
          )}
        </div>
      )}

      <textarea
        className="canvasMainComposerPrompt"
        rows={1}
        value={prompt}
        disabled={running}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void runImage();
          }
        }}
        placeholder={mode === "image" ? "O que você quer criar?" : "Descreva o vídeo que você quer criar..."}
        aria-label="Prompt principal"
      />

      {(runLabel || error) && <div className={`canvasMainComposerRunState ${error ? "error" : ""}`}>{error || runLabel}</div>}

      <div className="canvasMainComposerFooter">
        <div className="canvasMainComposerTools">
          <button className="canvasMainComposerIcon" type="button" aria-label="Adicionar mídia ou bloco" disabled={running} onClick={openCanvasLibrary}>＋</button>
          <span className="canvasMainComposerAgent">Agente</span>
        </div>
        <div className="canvasMainComposerActions">
          <button className="canvasMainComposerSummary" type="button" disabled={running} aria-expanded={settingsOpen} onClick={() => setSettingsOpen((current) => !current)}>{summary}<span aria-hidden="true">⌄</span></button>
          <button className="canvasMainComposerSubmit" type="button" aria-label="Gerar" disabled={submitDisabled} title={submitTitle} onClick={() => void runImage()}>{running ? "…" : "↑"}</button>
        </div>
      </div>
    </section>
  );
}
