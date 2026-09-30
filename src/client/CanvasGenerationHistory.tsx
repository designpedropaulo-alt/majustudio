import { useEffect, useState } from "react";
import type { GenerationHistoryEntry, GenerationHistoryResponse } from "../shared/generation-history";
import "./canvas-generation-history.css";

type Props = {
  projectId: string;
  sourceNodeId: string;
  refreshKey?: string;
};

const STATUS_LABEL: Record<GenerationHistoryEntry["status"], string> = {
  queued: "Na fila",
  running: "Gerando",
  succeeded: "Concluído",
  failed: "Erro",
};

function dateLabel(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function creditsLabel(entry: GenerationHistoryEntry) {
  const value = entry.actualCredits ?? entry.estimatedCredits;
  if (value == null) return null;
  return `${entry.actualCredits != null ? "Real" : "Estimado"}: ${value.toFixed(2).replace(".", ",")}`;
}

export function CanvasGenerationHistory({ projectId, sourceNodeId, refreshKey = "" }: Props) {
  const [entries, setEntries] = useState<GenerationHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    void fetch(`/api/projects/${encodeURIComponent(projectId)}/generation-history/${encodeURIComponent(sourceNodeId)}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("generation_history_failed");
        return await response.json() as GenerationHistoryResponse;
      })
      .then((payload) => {
        if (!cancelled) setEntries(payload.entries ?? []);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [projectId, refreshKey, sourceNodeId]);

  return <section className="canvasGenerationHistory">
    <div className="canvasGenerationHistoryHead"><strong>HISTÓRICO</strong><span>{entries.length ? `${entries.length} execuções` : ""}</span></div>
    {loading && <div className="canvasGenerationHistoryEmpty">Carregando histórico…</div>}
    {!loading && failed && <div className="canvasGenerationHistoryEmpty">Não foi possível carregar o histórico.</div>}
    {!loading && !failed && entries.length === 0 && <div className="canvasGenerationHistoryEmpty">Nenhuma geração neste bloco ainda.</div>}
    {!loading && !failed && entries.slice(0, 6).map((entry) => {
      const credits = creditsLabel(entry);
      return <div className={`canvasGenerationHistoryItem status-${entry.status}`} key={entry.jobId}>
        <div className="canvasGenerationHistoryMain"><span className="canvasGenerationHistoryStatus"><i />{STATUS_LABEL[entry.status]}</span><span>{dateLabel(entry.createdAt)}</span></div>
        <div className="canvasGenerationHistoryMeta">
          <span>{entry.providerModel || entry.providerKey || "provider pendente"}</span>
          {credits && <span>{credits}</span>}
        </div>
        {entry.errorCode && <div className="canvasGenerationHistoryError">{entry.errorCode}</div>}
        {entry.resultUrl && <a className="canvasGenerationHistoryResult" href={entry.resultUrl} target="_blank" rel="noreferrer">Abrir resultado</a>}
      </div>;
    })}
  </section>;
}
