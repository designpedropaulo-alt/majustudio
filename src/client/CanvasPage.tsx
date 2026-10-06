import { useEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DnaProfile } from "../shared/dna";
import type { LibraryAsset } from "../shared/library";
import type { Project } from "../shared/projects";
import type { WorkspaceNode, WorkspaceSnapshot } from "../shared/workspace";
import {
  INITIAL_CANVAS_WORKSPACE_STATE,
  canvasSettingsSummary,
  canvasWorkspaceReducer,
  nextCanvasNodePosition,
  type CanvasRatio,
  type CanvasResolution,
} from "./canvas-state";
import "./canvas.css";

type Props = {
  project: Project;
  onBack: () => void;
};

type ResourceTab = "library" | "dna";
type DragState = {
  id: string;
  startX: number;
  startY: number;
  nodeX: number;
  nodeY: number;
};

type PanState = {
  startX: number;
  startY: number;
  viewportX: number;
  viewportY: number;
};

const RATIOS: Array<{ value: CanvasRatio; label: string; width: number; height: number }> = [
  { value: "1:1", label: "Quadrado", width: 22, height: 22 },
  { value: "4:5", label: "Retrato", width: 19, height: 24 },
  { value: "3:4", label: "Retrato", width: 18, height: 24 },
  { value: "9:16", label: "Story", width: 14, height: 25 },
  { value: "16:9", label: "Paisagem", width: 26, height: 15 },
];

const RESOLUTIONS: CanvasResolution[] = ["1K", "2K", "4K"];

function mediaKind(asset: LibraryAsset): "image" | "video" {
  return asset.kind === "video" || asset.mimeType.startsWith("video/") ? "video" : "image";
}

export function CanvasPage({ project, onBack }: Props) {
  const [state, dispatch] = useReducer(canvasWorkspaceReducer, INITIAL_CANVAS_WORKSPACE_STATE);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [resourceTab, setResourceTab] = useState<ResourceTab>("library");
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [dna, setDna] = useState<DnaProfile | null>(null);
  const [resourceLoading, setResourceLoading] = useState(false);
  const [resourceError, setResourceError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<PanState | null>(null);

  useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    setSaveStatus("idle");
    dispatch({ type: "load", value: INITIAL_CANVAS_WORKSPACE_STATE });

    void fetch(`/api/projects/${project.id}/workspace`)
      .then(async (response) => {
        if (!response.ok) throw new Error("workspace_load_failed");
        return response.json() as Promise<{ snapshot: WorkspaceSnapshot | null }>;
      })
      .then((payload) => {
        if (cancelled) return;
        if (payload.snapshot) dispatch({ type: "load", value: payload.snapshot });
        setHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setHydrated(true);
        setSaveStatus("error");
      });

    return () => { cancelled = true; };
  }, [project.id]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      setSaveStatus("saving");
      void fetch(`/api/projects/${project.id}/workspace`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot: state }),
      }).then((response) => {
        if (!response.ok) throw new Error("workspace_save_failed");
        setSaveStatus("saved");
      }).catch(() => setSaveStatus("error"));
    }, 500);

    return () => window.clearTimeout(timer);
  }, [hydrated, project.id, state]);

  useEffect(() => {
    if (!resourcesOpen) return;
    const controller = new AbortController();
    setResourceLoading(true);
    setResourceError("");

    void Promise.all([
      fetch("/api/library", { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error("library_load_failed");
        return response.json() as Promise<{ assets: LibraryAsset[] }>;
      }),
      fetch("/api/dna/maju", { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error("dna_load_failed");
        return response.json() as Promise<{ profile: DnaProfile }>;
      }),
    ]).then(([libraryPayload, dnaPayload]) => {
      setAssets(libraryPayload.assets);
      setDna(dnaPayload.profile);
      setResourceLoading(false);
    }).catch((error) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setResourceLoading(false);
      setResourceError("Não foi possível carregar Biblioteca e DNA.");
    });

    return () => controller.abort();
  }, [resourcesOpen]);

  function addAsset(asset: LibraryAsset) {
    const position = nextCanvasNodePosition(state.nodes.length, window.innerWidth);
    dispatch({
      type: "addAssetNode",
      value: {
        id: crypto.randomUUID(),
        type: "asset",
        x: position.x,
        y: position.y,
        assetId: asset.id,
        name: asset.name,
        mediaKind: mediaKind(asset),
      },
    });
    setResourcesOpen(false);
  }

  function addDna() {
    if (!dna) return;
    const position = nextCanvasNodePosition(state.nodes.length, window.innerWidth);
    dispatch({
      type: "addDnaNode",
      value: {
        id: crypto.randomUUID(),
        type: "dna",
        x: position.x,
        y: position.y,
        profileId: "maju",
        name: "MAJU",
        identityBoardAssetId: dna.identityBoard?.id ?? null,
      },
    });
    setResourcesOpen(false);
  }

  function beginNodeDrag(event: ReactPointerEvent<HTMLElement>, node: WorkspaceNode) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: node.id,
      startX: event.clientX,
      startY: event.clientY,
      nodeX: node.x,
      nodeY: node.y,
    };
  }

  function moveNode(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const zoom = state.viewport.zoom || 1;
    dispatch({
      type: "moveNode",
      id: drag.id,
      x: drag.nodeX + (event.clientX - drag.startX) / zoom,
      y: drag.nodeY + (event.clientY - drag.startY) / zoom,
    });
  }

  function endNodeDrag() {
    dragRef.current = null;
  }

  function beginCanvasPan(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest(".canvasNode")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      viewportX: state.viewport.x,
      viewportY: state.viewport.y,
    };
  }

  function moveCanvas(event: ReactPointerEvent<HTMLElement>) {
    const pan = panRef.current;
    if (!pan) return;
    dispatch({
      type: "setViewport",
      x: pan.viewportX + event.clientX - pan.startX,
      y: pan.viewportY + event.clientY - pan.startY,
    });
  }

  function endCanvasPan() {
    panRef.current = null;
  }

  return (
    <main className="canvasWorkspace" aria-label={`Canvas do projeto ${project.name}`}>
      <header className="canvasTopbar">
        <div className="canvasTopbarLeft">
          <button className="canvasRoundButton" type="button" onClick={onBack} aria-label="Voltar para projetos">←</button>
          <button className="canvasBrand" type="button" onClick={onBack}>MAJUSTUDIO</button>
        </div>
        <div className="canvasProjectTitle" title={project.name}>{project.name}</div>
        <div className="canvasTopbarRight">
          <span className={`canvasSaveStatus ${saveStatus}`}>
            {saveStatus === "saving" ? "Salvando…" : saveStatus === "error" ? "Erro ao salvar" : saveStatus === "saved" ? "Salvo" : ""}
          </span>
          <div className="canvasZoom" aria-label="Controle de zoom">
            <button type="button" onClick={() => dispatch({ type: "zoom", value: state.viewport.zoom - .1 })} aria-label="Diminuir zoom">−</button>
            <button type="button" onClick={() => dispatch({ type: "resetViewport" })} aria-label="Redefinir zoom">{Math.round(state.viewport.zoom * 100)}%</button>
            <button type="button" onClick={() => dispatch({ type: "zoom", value: state.viewport.zoom + .1 })} aria-label="Aumentar zoom">＋</button>
          </div>
        </div>
      </header>

      <section
        className="canvasStage"
        onPointerDown={beginCanvasPan}
        onPointerMove={moveCanvas}
        onPointerUp={endCanvasPan}
        onPointerCancel={endCanvasPan}
      >
        <div
          className="canvasWorld"
          style={{ transform: `translate(${state.viewport.x}px, ${state.viewport.y}px) scale(${state.viewport.zoom})` }}
        >
          <div className="canvasGrid" aria-hidden="true" />

          {state.nodes.map((node) => (
            <article
              key={node.id}
              className={`canvasNode canvasNode${node.type === "dna" ? "Dna" : "Asset"}`}
              style={{ left: node.x, top: node.y }}
              onPointerDown={(event) => beginNodeDrag(event, node)}
              onPointerMove={moveNode}
              onPointerUp={endNodeDrag}
              onPointerCancel={endNodeDrag}
            >
              <div className="canvasNodeHead">
                <span>{node.type === "dna" ? "DNA" : node.mediaKind === "video" ? "VÍDEO" : "IMAGEM"}</span>
                <button type="button" aria-label={`Remover ${node.name}`} onClick={() => dispatch({ type: "removeNode", id: node.id })}>×</button>
              </div>

              {node.type === "asset" ? (
                <div className="canvasNodeMedia">
                  {node.mediaKind === "video"
                    ? <video src={`/api/library/${node.assetId}/content`} muted preload="metadata" />
                    : <img src={`/api/library/${node.assetId}/content`} alt="" draggable={false} />}
                </div>
              ) : (
                <div className="canvasNodeMedia canvasNodeDnaMedia">
                  {node.identityBoardAssetId
                    ? <img src={`/api/library/${node.identityBoardAssetId}/content`} alt="" draggable={false} />
                    : <span>◎</span>}
                </div>
              )}

              <div className="canvasNodeLabel">
                <strong>{node.name}</strong>
                <small>{node.type === "dna" ? "Identidade canônica" : "Referência do Canvas"}</small>
              </div>
            </article>
          ))}
        </div>

        {state.nodes.length === 0 && (
          <div className="canvasEmptyState">
            <span className="canvasEmptyDot" />
            <strong>Canvas pronto.</strong>
            <small>Adicione uma referência ou escreva o que você quer criar.</small>
          </div>
        )}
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
              <div className="canvasResourcePanel" role="dialog" aria-label="Adicionar recurso ao Canvas">
                <div className="canvasResourceTabs">
                  <button className={resourceTab === "library" ? "active" : ""} type="button" onClick={() => setResourceTab("library")}>Biblioteca</button>
                  <button className={resourceTab === "dna" ? "active" : ""} type="button" onClick={() => setResourceTab("dna")}>DNA</button>
                  <button className="canvasResourceClose" type="button" onClick={() => setResourcesOpen(false)} aria-label="Fechar">×</button>
                </div>

                {resourceLoading && <div className="canvasResourceState">Carregando recursos reais…</div>}
                {resourceError && <div className="canvasResourceState error">{resourceError}</div>}

                {!resourceLoading && !resourceError && resourceTab === "library" && (
                  <div className="canvasLibraryGrid">
                    {assets.map((asset) => (
                      <button key={asset.id} className="canvasLibraryCard" type="button" onClick={() => addAsset(asset)}>
                        <span className="canvasLibraryThumb">
                          {mediaKind(asset) === "video"
                            ? <video src={asset.url} muted preload="metadata" />
                            : <img src={asset.url} alt="" loading="lazy" />}
                        </span>
                        <strong>{asset.name}</strong>
                        <small>{asset.kind === "identity" ? "Identidade" : mediaKind(asset) === "video" ? "Vídeo" : "Imagem"}</small>
                      </button>
                    ))}
                    {!assets.length && <div className="canvasResourceState">Sua Biblioteca está vazia.</div>}
                  </div>
                )}

                {!resourceLoading && !resourceError && resourceTab === "dna" && dna && (
                  <div className="canvasDnaPicker">
                    <button className="canvasDnaCard" type="button" onClick={addDna}>
                      <span className="canvasDnaThumb">
                        {dna.identityBoard
                          ? <img src={dna.identityBoard.url} alt="" />
                          : <span>◎</span>}
                      </span>
                      <div>
                        <strong>{dna.name}</strong>
                        <small>DNA canônico · {dna.identityBoard ? "Identity Board conectado" : "sem Identity Board"}</small>
                      </div>
                      <b>＋</b>
                    </button>
                    <div className="canvasDnaMeta">
                      <span>{dna.authorities.face_close.length} rosto</span>
                      <span>{dna.authorities.expression_angle.length} ângulos</span>
                      <span>{dna.authorities.full_body.length} corpo</span>
                      <span>{dna.authorities.back.length} costas</span>
                    </div>
                  </div>
                )}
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
