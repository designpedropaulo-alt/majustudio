import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import type { CanvasBoard } from "../../shared/canvas";
import { CanvasV42Page } from "./CanvasV42Page";
import type { V42BoardSnapshot } from "./canvas-v42-adapter";
import { loadV42Project, saveV42Project } from "./canvas-v42-store";

function PreviewApp() {
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("projectId")?.trim() || "";
  const [snapshot, setSnapshot] = useState<V42BoardSnapshot | null>(null);
  const [baseBoard, setBaseBoard] = useState<CanvasBoard | null>(null);
  const [status, setStatus] = useState(projectId ? "Carregando board real…" : "Modo local · sem persistência");
  const [ready, setReady] = useState(!projectId);
  const saveTimer = useRef<number | null>(null);
  const latestSnapshot = useRef<V42BoardSnapshot | null>(null);
  const baseRef = useRef<CanvasBoard | null>(null);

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
        setStatus("Board real carregada · autosave protegido");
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
    if (!projectId || !baseRef.current) return;

    setStatus("Alterações locais · aguardando autosave…");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const current = latestSnapshot.current;
      const base = baseRef.current;
      if (!current || !base) return;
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

  if (!ready) {
    return <div style={{ padding: 24, color: "white", background: "black", minHeight: "100vh", fontFamily: "system-ui" }}>{status}</div>;
  }

  return (
    <CanvasV42Page
      key={projectId || "local"}
      initialSnapshot={snapshot}
      onSnapshotChange={onSnapshotChange}
      persistenceLabel={status}
    />
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><PreviewApp /></React.StrictMode>,
);
