import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import type { CanvasBoard } from "../../shared/canvas";
import { CanvasV42Page } from "./CanvasV42Page";
import type { V42BoardSnapshot } from "./canvas-v42-adapter";
import { executeV42ImageGeneration } from "./canvas-v42-generation";
import { loadV42Project, saveV42Project } from "./canvas-v42-store";
import { uploadV42Files } from "./canvas-v42-upload";

function PreviewApp() {
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("projectId")?.trim() || "";
  const [snapshot, setSnapshot] = useState<V42BoardSnapshot | null>(null);
  const [baseBoard, setBaseBoard] = useState<CanvasBoard | null>(null);
  const [status, setStatus] = useState(projectId ? "Carregando board real…" : "Modo local · geração simulada");
  const [ready, setReady] = useState(!projectId);
  const saveTimer = useRef<number | null>(null);
  const latestSnapshot = useRef<V42BoardSnapshot | null>(null);
  const baseRef = useRef<CanvasBoard | null>(null);
  const generationBusyRef = useRef(false);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    void loadV42Project(projectId)
      .then((loaded) => {
        if (cancelled) return;
        setSnapshot(loaded.snapshot);
        setBaseBoard(loaded.baseBoard);
        baseRef.current = loaded.baseBoard;
        latestSnapshot.current = loaded.snapshot;
        setStatus("Board real carregada · geração real habilitada");
        setReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus(error instanceof Error ? error.message : "Falha ao carregar board");
        setReady(false);
      });
    return () => { cancelled = true; };
  }, [projectId]);

  function onSnapshotChange(next: V42BoardSnapshot) {
    latestSnapshot.current = next;
    setSnapshot(next);
    if (!projectId || !baseRef.current || generationBusyRef.current) return;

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
    if (!projectId || !base) throw new Error("v42_real_generation_requires_project");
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
          const variation = generationStatus.total && generationStatus.total > 1
            ? ` · ${generationStatus.completed ?? 0}/${generationStatus.total}`
            : "";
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
    if (!projectId) throw new Error("v42_real_upload_requires_project");
    setStatus(files.length > 1 ? `Enviando ${files.length} referências para R2…` : "Enviando arquivo para R2…");
    try {
      const uploaded = await uploadV42Files(files);
      setStatus(uploaded.length > 1 ? `${uploaded.length} referências enviadas` : "Upload concluído · aguardando autosave");
      return uploaded;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Falha no upload");
      throw error;
    }
  }

  if (!ready) {
    return <div style={{ padding: 24, color: "white", background: "black", minHeight: "100vh", fontFamily: "system-ui" }}>{status}</div>;
  }

  return (
    <CanvasV42Page
      key={projectId || "local"}
      initialSnapshot={snapshot}
      onSnapshotChange={onSnapshotChange}
      onGenerateImage={projectId && baseBoard ? onGenerateImage : undefined}
      onUploadFiles={projectId && baseBoard ? onUploadFiles : undefined}
      persistenceLabel={status}
    />
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><PreviewApp /></React.StrictMode>,
);