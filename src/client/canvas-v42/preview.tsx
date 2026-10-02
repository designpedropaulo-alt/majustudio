import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import type { V42BoardSnapshot, V42Result } from "./canvas-v42-adapter";
import type { V42ResourceAction } from "./canvas-v42-resources";
import type { V42UploadedAsset } from "./canvas-v42-upload";
import { CanvasV42Page } from "./CanvasV42Page";
import { CanvasV42ApprovedPreview } from "./approved/CanvasV42ApprovedPreview";
import { V42CroquiRuntimeBridge } from "./croqui/runtime-bridge";
import "./canvas-v42-resources.css";

function PreviewApp() {
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("projectId")?.trim() || "";

  // No projectId = visual-only approval surface. It cannot reach real project data.
  if (!projectId) return <CanvasV42ApprovedPreview />;
  return <ConnectedPreview projectId={projectId} />;
}

function ConnectedPreview({ projectId }: { projectId: string }) {
  const bridgeRef = useRef<V42CroquiRuntimeBridge | null>(null);
  const [snapshot, setSnapshot] = useState<V42BoardSnapshot | null>(null);
  const [resources, setResources] = useState<Awaited<ReturnType<V42CroquiRuntimeBridge["load"]>>["resources"] | null>(null);
  const [status, setStatus] = useState("Carregando board real…");
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const generationBusyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const bridge = new V42CroquiRuntimeBridge(projectId);
    bridgeRef.current = bridge;
    setStatus("Carregando board + Biblioteca + DNA…");
    void bridge.load()
      .then((loaded) => {
        if (cancelled) return;
        setSnapshot(loaded.snapshot);
        setResources(loaded.resources);
        setStatus("Board real + Biblioteca + DNA carregados");
        setReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus(error instanceof Error ? error.message : "Falha ao carregar preview real");
        setReady(false);
      });
    return () => {
      cancelled = true;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (bridgeRef.current === bridge) bridgeRef.current = null;
    };
  }, [projectId]);

  function onSnapshotChange(next: V42BoardSnapshot) {
    setSnapshot(next);
    const bridge = bridgeRef.current;
    if (!bridge || generationBusyRef.current) return;
    setStatus("Alterações locais · aguardando autosave…");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (generationBusyRef.current || !bridgeRef.current) return;
      setStatus("Salvando board real…");
      void bridgeRef.current.saveSnapshot(next)
        .then((saved) => {
          setSnapshot(saved.snapshot);
          setResources(saved.resources);
          setStatus("Salvo na board real");
        })
        .catch((error) => setStatus(error instanceof Error ? error.message : "Falha ao salvar"));
    }, 700);
  }

  async function onGenerateImage(request: {
    sourceNodeId: string;
    quantity: 1 | 2 | 3 | 4;
    snapshot: V42BoardSnapshot;
    onStatus: (status: { status: string; progress?: number; stage: string; completed?: number; total?: number }) => void;
  }) {
    const bridge = bridgeRef.current;
    if (!bridge) throw new Error("v42_croqui_not_loaded");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    generationBusyRef.current = true;
    setStatus("Gerando imagem real…");
    try {
      const generated = await bridge.generateImage({
        sourceNodeId: request.sourceNodeId,
        quantity: request.quantity,
        snapshot: request.snapshot,
        onStatus: (generationStatus) => {
          request.onStatus(generationStatus);
          const variation = generationStatus.total && generationStatus.total > 1
            ? ` · ${generationStatus.completed ?? 0}/${generationStatus.total}`
            : "";
          setStatus(`${generationStatus.stage}${variation}`);
        },
      });
      setSnapshot(generated.snapshot);
      setResources(generated.resources);
      setStatus(request.quantity > 1 ? `${request.quantity} variações concluídas` : "Geração concluída");
      return generated.snapshot;
    } finally {
      generationBusyRef.current = false;
    }
  }

  async function onUploadFiles(files: File[]): Promise<V42UploadedAsset[]> {
    const bridge = bridgeRef.current;
    if (!bridge) throw new Error("v42_croqui_not_loaded");
    setStatus(files.length > 1 ? `Enviando ${files.length} referências para R2…` : "Enviando arquivo para R2…");
    try {
      const uploaded = await bridge.upload(files);
      setResources(bridge.state.resources);
      setStatus(uploaded.length > 1 ? `${uploaded.length} referências enviadas` : "Upload concluído · aguardando autosave");
      return uploaded;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Falha no upload");
      throw error;
    }
  }

  async function onFavoriteAsset(assetId: string, favorite: boolean) {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    const state = await bridge.favorite(assetId, favorite);
    setResources(state.resources);
    setStatus(favorite ? "Adicionado aos favoritos" : "Removido dos favoritos");
  }

  async function onResultAction(result: V42Result, action: V42ResourceAction) {
    const bridge = bridgeRef.current;
    if (!bridge) throw new Error("v42_croqui_not_loaded");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    generationBusyRef.current = true;
    setStatus(action === "variation" ? "Preparando variação…" : action === "animate" ? "Preparando animação…" : "Preparando referência…");
    try {
      const state = await bridge.actOnResult(result, action);
      setSnapshot(state.snapshot);
      setResources(state.resources);
      setStatus(action === "variation" ? "Variação preparada · revise o prompt" : action === "animate" ? "Imagem conectada ao bloco de animação" : "Mídia conectada como referência");
      return state.snapshot;
    } finally {
      generationBusyRef.current = false;
    }
  }

  if (!ready || !resources) {
    return <div style={{ padding: 24, color: "white", background: "black", minHeight: "100vh", fontFamily: "system-ui" }}>{status}</div>;
  }

  return <CanvasV42Page
    key={projectId}
    initialSnapshot={snapshot}
    onSnapshotChange={onSnapshotChange}
    onGenerateImage={onGenerateImage}
    onUploadFiles={onUploadFiles}
    resources={resources}
    onFavoriteAsset={onFavoriteAsset}
    onResultAction={onResultAction}
    persistenceLabel={status}
  />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><PreviewApp /></React.StrictMode>,
);
