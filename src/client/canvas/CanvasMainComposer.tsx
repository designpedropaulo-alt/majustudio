import { useMemo, useState } from "react";
import type { ReactNode } from "react";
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

function formatCredits(value: number) {
  return value.toFixed(2).replace(".", ",");
}

function Choice<T extends string | number>({
  value,
  current,
  onChoose,
  children,
}: {
  value: T;
  current: T;
  onChoose: (value: T) => void;
  children: ReactNode;
}) {
  return <button className={`canvasMainComposerChoice ${current === value ? "active" : ""}`} type="button" onClick={() => onChoose(value)}>{children}</button>;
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
    if (mode === "image") return `Imagem · ${image.ratio} · ${image.resolution}`;
    return `Vídeo · ${video.ratio} · ${video.resolution} · ${video.duration}s`;
  }, [image.ratio, image.resolution, mode, video.duration, video.ratio, video.resolution]);

  const quantity = mode === "image" ? image.quantity : video.quantity;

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
        onStatus: ({ variation, quantity: total, status }) => {
          const prefix = total > 1 ? `${variation}/${total} · ` : "";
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
          <div className="canvasMainComposerSettingsMode">
            <button className={mode === "image" ? "active" : ""} type="button" onClick={() => setMode("image")}>▧&nbsp; Imagem</button>
            <button className={mode === "video" ? "active" : ""} type="button" onClick={() => setMode("video")}>▶&nbsp; Vídeo</button>
          </div>

          {mode === "image" ? (
            <>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Modelo</div>
                <div className="canvasMainComposerSegment cols2">
                  <Choice value="gpt-image-2.5-sunburst" current={image.model} onChoose={(model) => setImage((current) => ({ ...current, model }))}>GPT 2.5 Sunburst</Choice>
                  <Choice value="gpt-image-2.5-flare" current={image.model} onChoose={(model) => setImage((current) => ({ ...current, model }))}>GPT 2.5 Flare</Choice>
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Proporção</div>
                <div className="canvasMainComposerSegment cols4">
                  {(["1:1", "4:5", "9:16", "16:9"] as ComposerImageRatio[]).map((ratio) => (
                    <Choice key={ratio} value={ratio} current={image.ratio} onChoose={(next) => setImage((current) => ({ ...current, ratio: next }))}>{ratio}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Resolução</div>
                <div className="canvasMainComposerSegment cols3">
                  {(["1K", "2K", "4K"] as ImageResolution[]).map((resolution) => (
                    <Choice key={resolution} value={resolution} current={image.resolution} onChoose={(next) => setImage((current) => ({ ...current, resolution: next }))}>{resolution}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Variações</div>
                <div className="canvasMainComposerSegment cols4">
                  {([1, 2, 3, 4] as Quantity[]).map((count) => (
                    <Choice key={count} value={count} current={image.quantity} onChoose={(next) => setImage((current) => ({ ...current, quantity: next }))}>x{count}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsFooter">
                <div className="canvasMainComposerCreditText">A geração vai usar <strong>≈ {formatCredits(imageCredits)} créditos</strong></div>
                <button className="canvasMainComposerSettingsDone" type="button" onClick={() => setSettingsOpen(false)}>Pronto</button>
              </div>
            </>
          ) : (
            <>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Modelo</div>
                <div className="canvasMainComposerSegment cols2">
                  {(["Kling 3.0 Turbo", "Kling 3.0"] as VideoSettings["model"][]).map((model) => (
                    <Choice key={model} value={model} current={video.model} onChoose={(next) => setVideo((current) => ({ ...current, model: next }))}>{model}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Formato</div>
                <div className="canvasMainComposerSegment cols3">
                  {(["16:9", "9:16", "1:1"] as VideoSettings["ratio"][]).map((ratio) => (
                    <Choice key={ratio} value={ratio} current={video.ratio} onChoose={(next) => setVideo((current) => ({ ...current, ratio: next }))}>{ratio}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Resolução</div>
                <div className="canvasMainComposerSegment cols2">
                  {(["720p", "1080p"] as VideoSettings["resolution"][]).map((resolution) => (
                    <Choice key={resolution} value={resolution} current={video.resolution} onChoose={(next) => setVideo((current) => ({ ...current, resolution: next }))}>{resolution}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Duração</div>
                <div className="canvasMainComposerSegment cols3">
                  {([5, 8, 10] as VideoSettings["duration"][]).map((duration) => (
                    <Choice key={duration} value={duration} current={video.duration} onChoose={(next) => setVideo((current) => ({ ...current, duration: next }))}>{duration}s</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsBlock">
                <div className="canvasMainComposerSettingsLabel">Variações</div>
                <div className="canvasMainComposerSegment cols4">
                  {([1, 2, 3, 4] as Quantity[]).map((count) => (
                    <Choice key={count} value={count} current={video.quantity} onChoose={(next) => setVideo((current) => ({ ...current, quantity: next }))}>x{count}</Choice>
                  ))}
                </div>
              </div>
              <div className="canvasMainComposerSettingsFooter">
                <div className="canvasMainComposerCreditText">Texto → vídeo <strong>ainda não conectado</strong></div>
                <button className="canvasMainComposerSettingsDone" type="button" onClick={() => setSettingsOpen(false)}>Pronto</button>
              </div>
            </>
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
          <div className="canvasMainComposerModeSwitch" role="group" aria-label="Tipo de geração">
            <button className={mode === "image" ? "active" : ""} type="button" disabled={running} onClick={() => setMode("image")}>Imagem</button>
            <button className={mode === "video" ? "active" : ""} type="button" disabled={running} onClick={() => setMode("video")}>Vídeo</button>
          </div>
        </div>
        <div className="canvasMainComposerActions">
          <button className="canvasMainComposerSummary" type="button" disabled={running} aria-expanded={settingsOpen} onClick={() => setSettingsOpen((current) => !current)}>
            <span className="canvasMainComposerSummaryIcon" aria-hidden="true">{mode === "image" ? "▧" : "▶"}</span>
            <span>{summary}</span>
            <span className="canvasMainComposerSummarySep">·</span>
            <span className="canvasMainComposerSummaryCount">◫ x{quantity}</span>
          </button>
          <button className={`canvasMainComposerSubmit ${running ? "loading" : ""}`} type="button" aria-label="Gerar" disabled={submitDisabled} title={submitTitle} onClick={() => void runImage()}>{running ? "" : "→"}</button>
        </div>
      </div>
    </section>
  );
}
