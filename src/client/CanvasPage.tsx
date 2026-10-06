import { useReducer, useState } from "react";
import type { Project } from "../shared/projects";
import {
  INITIAL_CANVAS_WORKSPACE_STATE,
  canvasSettingsSummary,
  canvasWorkspaceReducer,
  type CanvasRatio,
  type CanvasResolution,
} from "./canvas-state";
import "./canvas.css";

type Props = {
  project: Project;
  onBack: () => void;
  onLibrary: () => void;
  onDna: () => void;
};

const RATIOS: Array<{ value: CanvasRatio; label: string; width: number; height: number }> = [
  { value: "1:1", label: "Quadrado", width: 22, height: 22 },
  { value: "4:5", label: "Retrato", width: 19, height: 24 },
  { value: "3:4", label: "Retrato", width: 18, height: 24 },
  { value: "9:16", label: "Story", width: 14, height: 25 },
  { value: "16:9", label: "Paisagem", width: 26, height: 15 },
];

const RESOLUTIONS: CanvasResolution[] = ["1K", "2K", "4K"];

export function CanvasPage({ project, onBack, onLibrary, onDna }: Props) {
  const [state, dispatch] = useReducer(canvasWorkspaceReducer, INITIAL_CANVAS_WORKSPACE_STATE);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);

  return (
    <main className="canvasWorkspace" aria-label={`Canvas do projeto ${project.name}`}>
      <header className="canvasTopbar">
        <div className="canvasTopbarLeft">
          <button className="canvasRoundButton" type="button" onClick={onBack} aria-label="Voltar para projetos">←</button>
          <button className="canvasBrand" type="button" onClick={onBack}>MAJUSTUDIO</button>
        </div>
        <div className="canvasProjectTitle" title={project.name}>{project.name}</div>
        <div className="canvasTopbarRight">
          <div className="canvasZoom" aria-label="Controle de zoom">
            <button type="button" onClick={() => dispatch({ type: "zoom", value: state.viewport.zoom - .1 })} aria-label="Diminuir zoom">−</button>
            <button type="button" onClick={() => dispatch({ type: "resetViewport" })} aria-label="Redefinir zoom">{Math.round(state.viewport.zoom * 100)}%</button>
            <button type="button" onClick={() => dispatch({ type: "zoom", value: state.viewport.zoom + .1 })} aria-label="Aumentar zoom">＋</button>
          </div>
        </div>
      </header>

      <section className="canvasStage">
        <div
          className="canvasGrid"
          style={{ transform: `translate(${state.viewport.x}px, ${state.viewport.y}px) scale(${state.viewport.zoom})` }}
          aria-hidden="true"
        />
        <div className="canvasEmptyState">
          <span className="canvasEmptyDot" />
          <strong>Canvas pronto.</strong>
          <small>Adicione uma referência ou escreva o que você quer criar.</small>
        </div>
      </section>

      <section className="canvasComposer" aria-label="Criação">
        <div className="canvasPromptRow">
          <div className="canvasResourceWrap">
            <button
              className={`canvasAddButton ${resourcesOpen ? "active" : ""}`}
              type="button"
              aria-expanded={resourcesOpen}
              aria-label="Adicionar recurso"
              onClick={() => {
                setResourcesOpen((value) => !value);
                setSettingsOpen(false);
              }}
            >＋</button>
            {resourcesOpen && (
              <div className="canvasResourceMenu" role="menu">
                <button type="button" role="menuitem" onClick={onLibrary}>
                  <span>▧</span><div><strong>Biblioteca</strong><small>Abrir seus arquivos reais</small></div>
                </button>
                <button type="button" role="menuitem" onClick={onDna}>
                  <span>◎</span><div><strong>DNA Maju</strong><small>Abrir identidade canônica</small></div>
                </button>
              </div>
            )}
          </div>

          <textarea
            value={state.prompt}
            onChange={(event) => dispatch({ type: "prompt", value: event.target.value })}
            placeholder="O que você quer criar?"
            aria-label="Prompt de criação"
            rows={1}
          />

          <button className="canvasSendButton" type="button" disabled aria-label="Gerar">↑</button>
        </div>

        <div className="canvasComposerFooter">
          <div className="canvasModeSwitch" aria-label="Tipo de geração">
            <button className={state.settings.mode === "image" ? "active" : ""} type="button" onClick={() => dispatch({ type: "mode", value: "image" })}>Imagem</button>
            <button className={state.settings.mode === "video" ? "active" : ""} type="button" onClick={() => dispatch({ type: "mode", value: "video" })}>Vídeo</button>
          </div>

          <div className="canvasSettingsWrap">
            <button
              className={`canvasSettingsSummary ${settingsOpen ? "active" : ""}`}
              type="button"
              aria-expanded={settingsOpen}
              onClick={() => {
                setSettingsOpen((value) => !value);
                setResourcesOpen(false);
              }}
            >
              {canvasSettingsSummary(state.settings)}
              <span aria-hidden="true">⌄</span>
            </button>

            {settingsOpen && (
              <div className="canvasSettingsPopover" role="dialog" aria-label="Configurações de criação">
                <div className="canvasSettingsHead">
                  <strong>Configurações</strong>
                  <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Fechar configurações">×</button>
                </div>

                <div className="canvasSettingGroup">
                  <span>Proporção</span>
                  <div className="canvasRatioGrid">
                    {RATIOS.map((ratio) => (
                      <button
                        key={ratio.value}
                        className={state.settings.ratio === ratio.value ? "active" : ""}
                        type="button"
                        onClick={() => dispatch({ type: "ratio", value: ratio.value })}
                      >
                        <i style={{ width: ratio.width, height: ratio.height }} />
                        <b>{ratio.value}</b>
                        <small>{ratio.label}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="canvasSettingGroup">
                  <span>Resolução</span>
                  <div className="canvasSegmented canvasSegmentedThree">
                    {RESOLUTIONS.map((resolution) => (
                      <button
                        key={resolution}
                        className={state.settings.resolution === resolution ? "active" : ""}
                        type="button"
                        onClick={() => dispatch({ type: "resolution", value: resolution })}
                      >{resolution}</button>
                    ))}
                  </div>
                </div>

                <div className="canvasSettingGroup">
                  <span>Quantidade</span>
                  <div className="canvasSegmented">
                    {([1, 2, 3, 4] as const).map((quantity) => (
                      <button
                        key={quantity}
                        className={state.settings.quantity === quantity ? "active" : ""}
                        type="button"
                        onClick={() => dispatch({ type: "quantity", value: quantity })}
                      >x{quantity}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
