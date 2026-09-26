import { useCallback, useEffect, useRef, useState } from "react";
import "./agent-control.css";

type AgentControlState = "offline" | "paused" | "starting" | "ready" | "generating" | "error";
type AgentControlStatus = {
  state: AgentControlState;
  desiredState: "active" | "paused";
  command: "activate" | "pause" | "restart";
  commandSeq: number;
  ackSeq: number;
  updatedAt: string | null;
  boot: { online: boolean; state: string; detail: string | null; lastSeenAt: string | null };
  agent: { online: boolean; state: string; detail: string | null; lastSeenAt: string | null };
};
type LiveGeneration = { progress: number | null; stage: string; runId: string; itemId: string };

const LABEL: Record<AgentControlState, string> = {
  offline: "Agent offline",
  paused: "Agent parado",
  starting: "Agent iniciando",
  ready: "Agent pronto",
  generating: "Gerando imagem",
  error: "Erro no Agent",
};

const PANEL_LABEL: Record<AgentControlState, string> = {
  offline: "Offline",
  paused: "Parado",
  starting: "Iniciando",
  ready: "Pronto",
  generating: "Gerando",
  error: "Erro",
};

function latestSeen(status: AgentControlStatus | null) {
  const value = status?.agent.lastSeenAt || status?.boot.lastSeenAt;
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  return seconds < 5 ? "agora" : seconds < 60 ? `${seconds}s atrás` : `${Math.floor(seconds / 60)}min atrás`;
}

function agentDetail(status: AgentControlStatus | null) {
  if (!status?.agent.detail) return "";
  try {
    const parsed = JSON.parse(status.agent.detail) as { readiness?: { detail?: string } };
    return parsed.readiness?.detail || status.agent.detail;
  } catch {
    return status.agent.detail;
  }
}

function liveGeneration(status: AgentControlStatus | null): LiveGeneration | null {
  if (!status?.agent.detail) return null;
  try {
    const parsed = JSON.parse(status.agent.detail) as { progress?: unknown; stage?: unknown; runId?: unknown; itemId?: unknown };
    const progress = Number(parsed.progress);
    return {
      progress: Number.isFinite(progress) ? progress : null,
      stage: typeof parsed.stage === "string" ? parsed.stage : "",
      runId: typeof parsed.runId === "string" ? parsed.runId : "",
      itemId: typeof parsed.itemId === "string" ? parsed.itemId : "",
    };
  } catch {
    return null;
  }
}

export function AgentControl() {
  const [status, setStatus] = useState<AgentControlStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/agent-control/status", { cache: "no-store" });
      if (!response.ok) throw new Error("status_failed");
      const payload = await response.json() as AgentControlStatus;
      setStatus(payload);
      setError("");
    } catch {
      setStatus((current) => current ? { ...current, state: "offline", boot: { ...current.boot, online: false }, agent: { ...current.agent, online: false } } : null);
      setError("Não foi possível consultar o MAJU Boot.");
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    const timer = window.setInterval(() => void loadStatus(), 1500);
    return () => window.clearInterval(timer);
  }, [loadStatus]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const command = useCallback(async (action: "activate" | "pause" | "restart") => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/agent-control/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = await response.json() as AgentControlStatus & { error?: string };
      if (!response.ok) throw new Error(payload.error || "command_failed");
      setStatus(payload);
      window.setTimeout(() => void loadStatus(), 500);
    } catch {
      setError("Não foi possível enviar o comando ao MAJU Boot.");
    } finally {
      setBusy(false);
    }
  }, [loadStatus]);

  const cancelCurrent = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/agent-control/cancel-current", { method: "POST" });
      const payload = await response.json() as AgentControlStatus & { error?: string };
      if (!response.ok) throw new Error(payload.error || "cancel_failed");
      setStatus(payload);
      window.setTimeout(() => void loadStatus(), 500);
    } catch {
      setError("Não foi possível cancelar a geração atual.");
    } finally {
      setBusy(false);
    }
  }, [loadStatus]);

  const state: AgentControlState = status?.state ?? "offline";
  const active = status?.desiredState === "active";
  const generating = state === "generating";
  const readinessDetail = state === "error" ? agentDetail(status) : "";
  const live = generating ? liveGeneration(status) : null;
  const pillLabel = generating && live?.progress != null ? `Gerando · ${live.progress}%` : LABEL[state];

  return (
    <div className="agentControl" ref={rootRef}>
      <div className="agentControlBar">
        <button className={`agentPill state-${state}`} type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open}>
          <span className="agentDot" aria-hidden="true" />
          <span>{pillLabel}</span>
        </button>
        {generating && (
          <button className="agentCancelPill" type="button" disabled={busy} onClick={() => void cancelCurrent()}>
            {busy ? "Cancelando…" : "Cancelar geração"}
          </button>
        )}
      </div>

      {(generating || error || readinessDetail) && (
        <div className={`agentLiveStatus ${error || readinessDetail ? "error" : ""}`} role="status" aria-live="polite">
          <strong>{error || readinessDetail ? "Falha no Agent" : live?.stage || "Geração em andamento"}</strong>
          {!error && !readinessDetail && <span>{live?.progress != null ? `${live.progress}% · ` : ""}acompanhe aqui sem sair do Studio</span>}
          {(error || readinessDetail) && <span>{error || readinessDetail}</span>}
        </div>
      )}

      {open && (
        <section className="agentPanel" aria-label="Controle do MAJU Agent">
          <div className="agentPanelHead">
            <span className={`agentDot state-${state}`} aria-hidden="true" />
            <div><strong>MAJU Agent</strong><span>Boot {status?.boot.online ? "online" : "offline"} · {LABEL[state].replace("Agent ", "")}</span></div>
          </div>

          <div className="agentStatusCard">
            <div className="agentStatusTitle"><strong>{PANEL_LABEL[state]}</strong><span>Project: MAJU Generation</span></div>
            {state === "starting" || generating ? <div className="agentProgress"><i /></div> : null}
            <dl>
              <dt>Boot</dt><dd>{status?.boot.online ? "Online" : "Offline"}</dd>
              <dt>Image Agent</dt><dd>{status?.agent.online ? (generating ? "Gerando" : state === "error" ? "Bloqueado" : "Online") : active ? "Iniciando" : "Parado"}</dd>
              <dt>Chrome</dt><dd>Controlado pelo Agent</dd>
              {generating && live?.stage && <><dt>Etapa atual</dt><dd>{live.stage}</dd></>}
              <dt>Última resposta</dt><dd>{latestSeen(status)}</dd>
            </dl>
          </div>

          {(error || readinessDetail) && <div className="agentError">{error || readinessDetail}</div>}

          <div className="agentActions">
            <button className="agentPrimaryButton" type="button" disabled={busy} onClick={() => void command(active ? "pause" : "activate")}>
              {busy ? "Enviando…" : active ? "Parar Agent" : "Ativar Agent"}
            </button>
            {generating && (
              <button className="agentSecondaryButton" type="button" disabled={busy} onClick={() => void cancelCurrent()}>
                Cancelar geração
              </button>
            )}
            <button className="agentSecondaryButton" type="button" disabled={busy || !active || generating} onClick={() => void command("restart")}>Reiniciar Agent</button>
          </div>
          <p>{generating ? "Cancelar geração interrompe o job atual e mantém o Agent ativo. Parar Agent cancela o job atual e desliga o Image Agent; o Boot continua online." : "Parar Agent desliga o Image Agent, mas mantém o Boot disponível no Mac para reativação pelo Studio."}</p>
        </section>
      )}
    </div>
  );
}
