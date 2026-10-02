import { useMemo, useState } from "react";
import "./canvas-main-composer.css";

type ComposerMode = "image" | "video";

type ImageSettings = {
  model: "GPT 2.5 Sunburst" | "GPT 2.5 Flare";
  resolution: "1024" | "1536";
  ratio: "1:1" | "4:5" | "9:16" | "16:9";
  quantity: 1 | 2 | 3 | 4;
};

type VideoSettings = {
  model: "Kling 3.0 Turbo" | "Kling 3.0";
  resolution: "720p" | "1080p";
  ratio: "9:16" | "16:9" | "1:1";
  duration: 5 | 8 | 10;
  quantity: 1 | 2 | 3 | 4;
};

const DEFAULT_IMAGE: ImageSettings = {
  model: "GPT 2.5 Sunburst",
  resolution: "1024",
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

export function CanvasMainComposer() {
  const [mode, setMode] = useState<ComposerMode>("image");
  const [prompt, setPrompt] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [image, setImage] = useState<ImageSettings>(DEFAULT_IMAGE);
  const [video, setVideo] = useState<VideoSettings>(DEFAULT_VIDEO);

  const summary = useMemo(() => {
    if (mode === "image") return `Imagem · ${image.resolution} · ${image.ratio} · x${image.quantity}`;
    return `Vídeo · ${video.resolution} · ${video.duration}s · ${video.ratio} · x${video.quantity}`;
  }, [image, mode, video]);

  return (
    <section className="canvasMainComposer" aria-label="Composer principal do Canvas" onPointerDown={(event) => event.stopPropagation()}>
      {settingsOpen && (
        <div className="canvasMainComposerSettings" role="dialog" aria-label="Configurações da geração">
          <div className="canvasMainComposerModeSwitch" role="group" aria-label="Tipo de geração">
            <button className={mode === "image" ? "active" : ""} type="button" onClick={() => setMode("image")}>Imagem</button>
            <button className={mode === "video" ? "active" : ""} type="button" onClick={() => setMode("video")}>Vídeo</button>
          </div>

          {mode === "image" ? (
            <div className="canvasMainComposerSettingsGrid">
              <label><span>Modelo</span><select value={image.model} onChange={(event) => setImage((current) => ({ ...current, model: event.target.value as ImageSettings["model"] }))}><option>GPT 2.5 Sunburst</option><option>GPT 2.5 Flare</option></select></label>
              <label><span>Resolução</span><select value={image.resolution} onChange={(event) => setImage((current) => ({ ...current, resolution: event.target.value as ImageSettings["resolution"] }))}><option value="1024">1024</option><option value="1536">1536</option></select></label>
              <label><span>Proporção</span><select value={image.ratio} onChange={(event) => setImage((current) => ({ ...current, ratio: event.target.value as ImageSettings["ratio"] }))}><option>1:1</option><option>4:5</option><option>9:16</option><option>16:9</option></select></label>
              <label><span>Variações</span><select value={image.quantity} onChange={(event) => setImage((current) => ({ ...current, quantity: Number(event.target.value) as ImageSettings["quantity"] }))}><option value="1">x1</option><option value="2">x2</option><option value="3">x3</option><option value="4">x4</option></select></label>
            </div>
          ) : (
            <div className="canvasMainComposerSettingsGrid">
              <label><span>Modelo</span><select value={video.model} onChange={(event) => setVideo((current) => ({ ...current, model: event.target.value as VideoSettings["model"] }))}><option>Kling 3.0 Turbo</option><option>Kling 3.0</option></select></label>
              <label><span>Resolução</span><select value={video.resolution} onChange={(event) => setVideo((current) => ({ ...current, resolution: event.target.value as VideoSettings["resolution"] }))}><option>720p</option><option>1080p</option></select></label>
              <label><span>Proporção</span><select value={video.ratio} onChange={(event) => setVideo((current) => ({ ...current, ratio: event.target.value as VideoSettings["ratio"] }))}><option>9:16</option><option>16:9</option><option>1:1</option></select></label>
              <label><span>Duração</span><select value={video.duration} onChange={(event) => setVideo((current) => ({ ...current, duration: Number(event.target.value) as VideoSettings["duration"] }))}><option value="5">5s</option><option value="8">8s</option><option value="10">10s</option></select></label>
              <label><span>Variações</span><select value={video.quantity} onChange={(event) => setVideo((current) => ({ ...current, quantity: Number(event.target.value) as VideoSettings["quantity"] }))}><option value="1">x1</option><option value="2">x2</option><option value="3">x3</option><option value="4">x4</option></select></label>
            </div>
          )}
        </div>
      )}

      <textarea
        className="canvasMainComposerPrompt"
        rows={1}
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        placeholder={mode === "image" ? "O que você quer criar?" : "Descreva o vídeo que você quer criar..."}
        aria-label="Prompt principal"
      />

      <div className="canvasMainComposerFooter">
        <div className="canvasMainComposerTools">
          <button className="canvasMainComposerIcon" type="button" aria-label="Adicionar mídia ou bloco" onClick={openCanvasLibrary}>＋</button>
          <span className="canvasMainComposerAgent">Agente</span>
        </div>
        <div className="canvasMainComposerActions">
          <button className="canvasMainComposerSummary" type="button" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((current) => !current)}>{summary}<span aria-hidden="true">⌄</span></button>
          <button className="canvasMainComposerSubmit" type="button" aria-label="Gerar — conexão em preparação" disabled title="A geração será conectada a este composer no próximo pacote">↑</button>
        </div>
      </div>
    </section>
  );
}
