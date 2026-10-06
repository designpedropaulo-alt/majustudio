import { useEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DnaProfile } from "../shared/dna";
import type { LibraryAsset } from "../shared/library";
import type { Project } from "../shared/projects";
import type {
  WorkspaceAssetNode,
  WorkspaceEdge,
  WorkspaceGenerationNode,
  WorkspaceNode,
  WorkspaceResultNode,
  WorkspaceSnapshot,
} from "../shared/workspace";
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
type JobResponse = {
  job: {
    id: string;
    sourceNodeId: string;
    status: "queued" | "running" | "succeeded" | "failed";
    errorCode: string | null;
  };
  result: {
    id: string;
    jobId: string;
    resultNodeId: string;
    libraryAssetId: string | null;
    mediaKind: "image" | "video";
    durationSeconds: number | null;
  } | null;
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

function nodeCenter(node: WorkspaceNode) {
  return { x: node.x + 105, y: node.y + 120 };
}

function generationLabel(status: WorkspaceGenerationNode["status"]) {
  if (status === "queued") return "Na fila";
  if (status === "running") return "Gerando…";
  if (status === "succeeded") return "Concluído";
  return "Falhou";
}

function snapScreenPixel(value: number) {
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  return Math.round(value * ratio) / ratio;
}

function snapWorldPixel(value: number, zoom: number) {
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  const safeZoom = zoom || 1;
  return Math.round(value * safeZoom * ratio) / (safeZoom * ratio);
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
  const [generationSubmitting, setGenerationSubmitting] = useState(false);
  const [generationError, setGenerationError] = useState("");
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

  useEffect(() => {
    const active = state.nodes.filter(
      (node): node is WorkspaceGenerationNode =>
        node.type === "generation" &&
        node.jobIds.length > 0 &&
        (node.status === "queued" || node.status === "running"),
    );
    if (!active.length) return;

    let cancelled = false;
    async function poll() {
      for (const generation of active) {
        const payloads: JobResponse[] = [];
        for (const jobId of generation.jobIds) {
          try {
            const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
            if (!response.ok) continue;
            payloads.push(await response.json() as JobResponse);
          } catch {
            // Keep polling. A transient request failure should not mutate a job into failed.
          }
        }
        if (cancelled || !payloads.length) continue;

        for (const payload of payloads) {
          if (!payload.result || !payload.result.libraryAssetId) continue;
          const existing = state.nodes.find(
            (node) => node.type === "result" && node.jobId === payload.job.id,
          );
          if (existing) continue;

          const source = state.nodes.find(
            (node): node is WorkspaceGenerationNode => node.id === generation.id && node.type === "generation",
          );
          const resultIndex = state.nodes.filter(
            (node) => node.type === "result" && generation.jobIds.includes(node.jobId),
          ).length;
          const value: WorkspaceResultNode = {
            id: payload.result.resultNodeId,
            type: "result",
            x: (source?.x ?? 160) + 280 + resultIndex * 34,
            y: (source?.y ?? 120) + resultIndex * 36,
            resultId: payload.result.id,
            libraryAssetId: payload.result.libraryAssetId,
            name: generation.prompt.trim().slice(0, 120) || (payload.result.mediaKind === "video" ? "Vídeo gerado" : "Imagem gerada"),
            mediaKind: payload.result.mediaKind,
            durationSeconds: payload.result.durationSeconds,
            jobId: payload.job.id,
          };
          dispatch({
            type: "upsertResultNode",
            value,
            edge: {
              id: `result:${generation.id}:${value.id}`,
              source: generation.id,
              target: value.id,
              role: "result",
            },
          });
        }

        const statuses = payloads.map((payload) => payload.job.status);
        const allDone = statuses.length === generation.jobIds.length &&
          statuses.every((status) => status === "succeeded" || status === "failed");
        if (allDone) {
          const failed = payloads.find((payload) => payload.job.status === "failed");
          dispatch({
            type: "patchGenerationNode",
            id: generation.id,
            patch: {
              status: failed ? "failed" : "succeeded",
              errorCode: failed?.job.errorCode ?? null,
            },
          });
        } else if (statuses.some((status) => status === "running")) {
          dispatch({ type: "patchGenerationNode", id: generation.id, patch: { status: "running", errorCode: null } });
        }
      }
    }

    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [project.id, state.nodes]);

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

  async function startGeneration(options?: {
    prompt?: string;
    kind?: "image" | "video";
    inheritedFromNodeId?: string;
  }) {
    const prompt = (options?.prompt ?? state.prompt).trim();
    const kind = options?.kind ?? state.settings.mode;
    if (!hydrated || generationSubmitting || !prompt) return;
    setGenerationSubmitting(true);
    setGenerationError("");
    setSettingsOpen(false);
    setResourcesOpen(false);

    const generationId = crypto.randomUUID();
    const position = nextCanvasNodePosition(state.nodes.length, window.innerWidth);
    const generation: WorkspaceGenerationNode = {
      id: generationId,
      type: "generation",
      x: position.x,
      y: position.y,
      prompt,
      generationKind: kind,
      status: "queued",
      jobIds: [],
      errorCode: null,
    };

    const inheritedEdges = options?.inheritedFromNodeId
      ? state.edges
          .filter((edge) =>
            edge.target === options.inheritedFromNodeId &&
            (edge.role === "reference" || edge.role === "identity")
          )
          .map((edge): WorkspaceEdge => ({
            id: crypto.randomUUID(),
            source: edge.source,
            target: generationId,
            role: edge.role,
          }))
      : null;

    const assetNodes = state.nodes.filter(
      (node): node is WorkspaceAssetNode => node.type === "asset",
    );
    const connectedAssets = kind === "image"
      ? assetNodes.filter((node) => node.mediaKind === "image")
      : [
          assetNodes.find((node) => node.mediaKind === "image"),
          assetNodes.find((node) => node.mediaKind === "video"),
        ].filter((node): node is WorkspaceAssetNode => Boolean(node));

    const edges: WorkspaceEdge[] = inheritedEdges ?? [
      ...connectedAssets.map((node) => ({
        id: crypto.randomUUID(),
        source: node.id,
        target: generationId,
        role: "reference" as const,
      })),
      ...state.nodes
        .filter((node) => node.type === "dna")
        .slice(0, 1)
        .map((node) => ({
          id: crypto.randomUUID(),
          source: node.id,
          target: generationId,
          role: "identity" as const,
        })),
    ];

    const requestSnapshot: WorkspaceSnapshot = {
      ...state,
      nodes: [...state.nodes, generation],
      edges: [...state.edges, ...edges],
    };

    try {
      const saved = await fetch(`/api/projects/${project.id}/workspace`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot: requestSnapshot }),
      });
      if (!saved.ok) throw new Error("workspace_save_failed");

      dispatch({ type: "addGenerationNode", value: generation, edges });

      const response = await fetch(`/api/projects/${project.id}/workspace-generations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceNodeId: generationId }),
      });
      const payload = await response.json() as { jobs?: Array<{ id: string }>; error?: string };
      if (!response.ok || !payload.jobs?.length) throw new Error(payload.error || "generation_start_failed");

      dispatch({
        type: "patchGenerationNode",
        id: generationId,
        patch: { jobIds: payload.jobs.map((job) => job.id), status: "queued", errorCode: null },
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "generation_start_failed";
      dispatch({ type: "patchGenerationNode", id: generationId, patch: { status: "failed", errorCode: code } });
      setGenerationError(
        code === "image_provider_not_ready"
          ? "O provedor de imagem não está disponível em produção."
          : code === "video_provider_not_ready"
            ? "O provedor de vídeo não está disponível em produção."
            : code === "video_anchor_image_required"
              ? "Adicione uma imagem ou o DNA MAJU antes de gerar vídeo."
              : "Não foi possível iniciar a geração."
      );
    } finally {
      setGenerationSubmitting(false);
    }
  }

  async function cancelGeneration(node: WorkspaceGenerationNode) {
    if (!node.jobIds.length) return;
    setGenerationError("");
    const results = await Promise.allSettled(
      node.jobIds.map(async (jobId) => {
        const response = await fetch(`/api/generation-jobs/${jobId}/cancel`, { method: "POST" });
        if (!response.ok && response.status !== 409) {
          throw new Error("cancel_failed");
        }
      }),
    );
    if (results.some((result) => result.status === "rejected")) {
      setGenerationError("Não foi possível cancelar todos os jobs.");
      return;
    }
    dispatch({
      type: "patchGenerationNode",
      id: node.id,
      patch: { status: "running", errorCode: null },
    });
  }

  function beginNodeDrag(event: ReactPointerEvent<HTMLElement>, node: WorkspaceNode) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("button,video,input,textarea,select")) return;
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
      x: snapWorldPixel(drag.nodeX + (event.clientX - drag.startX) / zoom, zoom),
      y: snapWorldPixel(drag.nodeY + (event.clientY - drag.startY) / zoom, zoom),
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
      x: snapScreenPixel(pan.viewportX + event.clientX - pan.startX),
      y: snapScreenPixel(pan.viewportY + event.clientY - pan.startY),
    });
  }

  function endCanvasPan() {
    panRef.current = null;
  }

  const worldX = snapScreenPixel(state.viewport.x);
  const worldY = snapScreenPixel(state.viewport.y);
  const isNativeScale = Math.abs(state.viewport.zoom - 1) < 0.0001;
  const worldStyle = isNativeScale
    ? {
        left: worldX,
        top: worldY,
        right: -worldX,
        bottom: -worldY,
      }
    : {
        transform: `translate(${worldX}px, ${worldY}px) scale(${state.viewport.zoom})`,
      };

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
          style={worldStyle}
        >
          <div className="canvasGrid" aria-hidden="true" />

          <svg className="canvasEdges" aria-hidden="true">
            {state.edges.map((edge) => {
              const source = state.nodes.find((node) => node.id === edge.source);
              const target = state.nodes.find((node) => node.id === edge.target);
              if (!source || !target) return null;
              const from = nodeCenter(source);
              const to = nodeCenter(target);
              return <line key={edge.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className={`canvasEdge ${edge.role}`} />;
            })}
          </svg>

          {state.nodes.map((node) => (
            <article
              key={node.id}
              className={`canvasNode canvasNode${node.type[0].toUpperCase() + node.type.slice(1)}`}
              style={{ left: node.x, top: node.y }}
              onPointerDown={(event) => beginNodeDrag(event, node)}
              onPointerMove={moveNode}
              onPointerUp={endNodeDrag}
              onPointerCancel={endNodeDrag}
            >
              <div className="canvasNodeHead">
                <span>
                  {node.type === "dna" ? "DNA"
                    : node.type === "asset" ? (node.mediaKind === "video" ? "VÍDEO" : "IMAGEM")
                    : node.type === "generation" ? (node.generationKind === "video" ? "GERAÇÃO · VÍDEO" : "GERAÇÃO · IMAGEM")
                    : (node.mediaKind === "video" ? "RESULTADO · VÍDEO" : "RESULTADO · IMAGEM")}
                </span>
                {(node.type !== "generation" || !["queued", "running"].includes(node.status)) && (
                  <button
                    type="button"
                    aria-label="Remover node"
                    onClick={() => dispatch({ type: "removeNode", id: node.id })}
                  >×</button>
                )}
              </div>

              {node.type === "asset" && (
                <div className="canvasNodeMedia">
                  {node.mediaKind === "video"
                    ? <video src={`/api/library/${node.assetId}/content`} muted preload="metadata" />
                    : <img src={`/api/library/${node.assetId}/content`} alt="" draggable={false} />}
                </div>
              )}

              {node.type === "dna" && (
                <div className="canvasNodeMedia canvasNodeDnaMedia">
                  {node.identityBoardAssetId
                    ? <img src={`/api/library/${node.identityBoardAssetId}/content`} alt="" draggable={false} />
                    : <span>◎</span>}
                </div>
              )}

              {node.type === "generation" && (
                <div className="canvasGenerationBody">
                  <p>{node.prompt}</p>
                  <span className={`canvasGenerationStatus ${node.status}`}>{generationLabel(node.status)}</span>
                  {(node.status === "queued" || node.status === "running") && node.jobIds.length > 0 && (
                    <button
                      className="canvasGenerationCancel"
                      type="button"
                      onClick={() => void cancelGeneration(node)}
                    >Cancelar</button>
                  )}
                  {node.status === "failed" && (
                    <button
                      className="canvasGenerationRetry"
                      type="button"
                      onClick={() => void startGeneration({
                        prompt: node.prompt,
                        kind: node.generationKind,
                        inheritedFromNodeId: node.id,
                      })}
                    >Tentar novamente</button>
                  )}
                  {node.errorCode && <small>{node.errorCode}</small>}
                </div>
              )}

              {node.type === "result" && (
                <div className="canvasNodeMedia">
                  {node.mediaKind === "video"
                    ? <video src={`/api/generation-results/${node.resultId}/media`} controls preload="metadata" playsInline />
                    : <img src={`/api/generation-results/${node.resultId}/media`} alt="" draggable={false} />}
                </div>
              )}

              <div className="canvasNodeLabel">
                <strong>
                  {node.type === "dna" ? node.name
                    : node.type === "asset" ? node.name
                    : node.type === "generation" ? "Criação"
                    : node.name}
                </strong>
                <small>
                  {node.type === "dna" ? "Identidade canônica"
                    : node.type === "asset" ? "Referência do Canvas"
                    : node.type === "generation" ? `${node.jobIds.length || state.settings.quantity} saída(s)`
                    : node.mediaKind === "video" && node.durationSeconds
                      ? `Vídeo · ${node.durationSeconds}s · salvo na Biblioteca`
                      : "Resultado salvo na Biblioteca"}
                </small>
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

          <button
            className="canvasSendButton"
            type="button"
            disabled={!hydrated || generationSubmitting || !state.prompt.trim()}
            aria-label={state.settings.mode === "video" ? "Gerar vídeo" : "Gerar imagem"}
            onClick={() => void startGeneration()}
          >{generationSubmitting ? "…" : "↑"}</button>
        </div>

        {generationError && <div className="canvasGenerationError">{generationError}</div>}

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

                {state.settings.mode === "image" ? (
                  <>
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
                  </>
                ) : (
                  <>
                    <div className="canvasSettingGroup">
                      <span>Resolução do vídeo</span>
                      <div className="canvasSegmented canvasSegmentedTwo">
                        {(["720p", "1080p"] as const).map((resolution) => (
                          <button
                            key={resolution}
                            className={state.settings.video.resolution === resolution ? "active" : ""}
                            type="button"
                            onClick={() => dispatch({ type: "videoResolution", value: resolution })}
                          >{resolution}</button>
                        ))}
                      </div>
                    </div>

                    <div className="canvasSettingGroup">
                      <span>Duração</span>
                      <div className="canvasSegmented canvasSegmentedTwo">
                        {([5, 10] as const).map((duration) => (
                          <button
                            key={duration}
                            className={state.settings.video.durationSeconds === duration ? "active" : ""}
                            type="button"
                            onClick={() => dispatch({ type: "videoDuration", value: duration })}
                          >{duration}s</button>
                        ))}
                      </div>
                    </div>

                    <div className="canvasSettingGroup">
                      <span>Movimento</span>
                      <div className="canvasSegmented canvasSegmentedThree">
                        {([
                          ["subtle", "Suave"],
                          ["natural", "Natural"],
                          ["dynamic", "Dinâmico"],
                        ] as const).map(([movement, label]) => (
                          <button
                            key={movement}
                            className={state.settings.video.movement === movement ? "active" : ""}
                            type="button"
                            onClick={() => dispatch({ type: "videoMovement", value: movement })}
                          >{label}</button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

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
