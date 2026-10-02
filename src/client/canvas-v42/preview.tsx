import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import type { CanvasBoard } from "../../shared/canvas";
import { CanvasV42Page } from "./CanvasV42Page";
import { CanvasV42ApprovedPreview } from "./approved/CanvasV42ApprovedPreview";
import { canvasBoardToV42, type V42BoardSnapshot, type V42Result } from "./canvas-v42-adapter";
import { executeV42ImageGeneration } from "./canvas-v42-generation";
import { applyV42ResultAction, loadV42Resources, setV42Favorite, type V42ResourceAction } from "./canvas-v42-resources";
import { loadV42Project, saveV42Board, saveV42Project } from "./canvas-v42-store";
import { uploadV42Files } from "./canvas-v42-upload";
import "./canvas-v42-resources.css";

function PreviewApp() {
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("projectId")?.trim() || "";

  // Visual approval mode: deliberately disconnected from production data.
  // This is the approved v42 shell and interaction language, used as the visual authority.
  if (!projectId) return <CanvasV42ApprovedPreview />;

  return <ConnectedPreview projectId={projectId} />;
}

function ConnectedPreview({ projectId }: { projectId: string }) {
  const [snapshot, setSnapshot] = useState<V42BoardSnapshot | null>(null);
  const [baseBoard, setBaseBoard] = useState<CanvasBoard | null>(null);
  const [resources, setResources] = useState<Awaited<ReturnType<typeof loadV42Resources>>>({ assets: [], dna: null! });
  const [status, setStatus] = useState("Carregando board real…");
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const latestSnapshot = useRef<V42BoardSnapshot | null>(null);
  const baseRef = useRef<CanvasBoard | null>(null);
  const generationBusyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setStatus("Carregando board + Biblioteca + DNA…");
    void Promise.all([loadV42Project(projectId), loadV42Resources()])
      .then(([loaded, loadedResources]) => {
        if (cancelled) return;
        setSnapshot(loaded.snapshot);
        setBaseBoard(loaded.baseBoard);
        setResources(loadedResources);
        baseRef.current = loaded.baseBoard;
        latestSnapshot.current = loaded.snapshot;
        setStatus("Board real + Biblioteca + DNA carregados");
        setReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus(error instanceof Error ? error.message : "Falha ao carregar preview real");
        setReady(false);
      });
    return () => { cancelled = true; };
  }, [projectId]);

  function onSnapshotChange(next: V42BoardSnapshot) {
    latestSnapshot.current = next;
    setSnapshot(next);
    if (!baseRef.current || generationBusyRef.current) return;
    setStatus("Alterações locais · aguardando autosave…");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const current = latestSnapshot.current;
      const base = baseRef.current;
      if (!current || !base || generationBusyRef.current) return;
      setStatus("Salvando board real…");
      void saveV42Project({ projectId, snapshot: current, baseBoard: base })
        .then((saved) => {
          baseRef.current = saved;
          setBaseBoard(saved);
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
    const base = baseRef.current;
    if (!base) throw new Error("v42_real_generation_requires_project");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    generationBusyRef.current = true;
    setStatus("Gerando imagem real…");
    try {
      const generated = await executeV42ImageGeneration({
        projectId,
        sourceNodeId: request.sourceNodeId,
        quantity: request.quantity,
        snapshot: request.snapshot,
        baseBoard: base,
        onStatus: (generationStatus) => {
          request.onStatus(generationStatus);
          const variation = generationStatus.total && generationStatus.total > 1 ? ` · ${generationStatus.completed ?? 0}/${generationStatus.total}` : "";
          setStatus(`${generationStatus.stage}${variation}`);
        },
      });
      baseRef.current = generated.board;
      latestSnapshot.current = generated.snapshot;
      setBaseBoard(generated.board);
      setSnapshot(generated.snapshot);
      setStatus(request.quantity > 1 ? `${request.quantity} variações concluídas` : "Geração concluída");
      return generated.snapshot;
    } finally {
      generationBusyRef.current = false;
    }
  }

  async function onUploadFiles(files: File[]) {
    setStatus(files.length > 1 ? `Enviando ${files.length} referências para R2…` : "Enviando arquivo para R2…");
    try {
      const uploaded = await uploadV42Files(files);
      const refreshed = await loadV42Resources();
      setResources(refreshed);
      setStatus(uploaded.length > 1 ? `${uploaded.length} referências enviadas` : "Upload concluído · aguardando autosave");
      return uploaded;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Falha no upload");
      throw error;
    }
  }

  async function onFavoriteAsset(assetId: string, favorite: boolean) {
    await setV42Favorite(assetId, favorite);
    setResources((current) => ({ ...current, assets: current.assets.map((asset) => asset.id === assetId ? { ...asset, favorite } : asset) }));
    setStatus(favorite ? "Adicionado aos favoritos" : "Removido dos favoritos");
  }

  async function onResultAction(result: V42Result, action: V42ResourceAction) {
    const base = baseRef.current;
    if (!base) throw new Error("v42_result_action_requires_project");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    generationBusyRef.current = true;
    setStatus(action === "variation" ? "Preparando variação…" : action === "animate" ? "Preparando animação…" : "Preparando referência…");
    try {
      const prepared = applyV42ResultAction({ board: base, resultId: result.id, action });
      const saved = await saveV42Board(projectId, prepared.board);
      const next = canvasBoardToV42(saved);
      baseRef.current = saved;
      latestSnapshot.current = next;
      setBaseBoard(saved);
      setSnapshot(next);
      setStatus(action === "variation" ? "Variação preparada · revise o prompt" : action === "animate" ? "Imagem conectada ao bloco de animação" : "Mídia conectada como referência");
      return next;
    } finally {
      generationBusyRef.current = false;
    }
  }

  if (!ready) return <div style={{ padding: 24, color: "white", background: "black", minHeight: "100vh", fontFamily: "system-ui" }}>{status}</div>;

  return <CanvasV42Page
    key={projectId}
    initialSnapshot={snapshot}
    onSnapshotChange={onSnapshotChange}
    onGenerateImage={baseBoard ? onGenerateImage : undefined}
    onUploadFiles={baseBoard ? onUploadFiles : undefined}
    resources={resources}
    onFavoriteAsset={baseBoard ? onFavoriteAsset : undefined}
    onResultAction={baseBoard ? onResultAction : undefined}
    persistenceLabel={status}
  />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><PreviewApp /></React.StrictMode>,
);
