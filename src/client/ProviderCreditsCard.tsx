import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "./canvas-v2.css";
import "./canvas-nodes-v3.css";
import "./canvas-node-card-polish.css";
import "./canvas-zoom.css";
import "./provider-credits.css";
import "./canvas-v4-studio.css";
import "./canvas-v4-studio-fixes.css";

type BalancePayload = {
  provider?: string;
  credits?: number;
  fetchedAt?: string;
  cached?: boolean;
  stale?: boolean;
  warning?: string;
  error?: string;
  retryAt?: string;
  retryAfterSeconds?: number;
};

type StoredBalance = {
  provider: string;
  credits: number;
  fetchedAt: string;
};

const STORAGE_KEY = "majustudio-provider-balance";

function loadStoredBalance(): StoredBalance | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBalance>;
    if (typeof parsed.credits !== "number" || !Number.isFinite(parsed.credits)) return null;
    if (typeof parsed.provider !== "string" || typeof parsed.fetchedAt !== "string") return null;
    return { provider: parsed.provider, credits: parsed.credits, fetchedAt: parsed.fetchedAt };
  } catch {
    return null;
  }
}

function saveStoredBalance(balance: StoredBalance) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(balance)); } catch { /* best effort */ }
}

function formatCredits(value: number) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
}

function readableError(error: string | null, retryAt: Date | null) {
  if (!error) return null;
  if (error === "provider_balance_429" && retryAt) {
    return `tente novamente às ${retryAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  const match = error.match(/provider_balance_(\d{3})/);
  if (match) return `erro ${match[1]}`;
  if (error === "provider_not_configured") return "provider não configurado";
  return "erro no saldo";
}

export function ProviderCreditsCard() {
  const initial = useMemo(() => loadStoredBalance(), []);
  const [credits, setCredits] = useState<number | null>(initial?.credits ?? null);
  const [provider, setProvider] = useState(initial?.provider ?? "Provider");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(initial ? new Date(initial.fetchedAt) : null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(Boolean(initial));
  const [retryAt, setRetryAt] = useState<Date | null>(null);
  const [topbarHost, setTopbarHost] = useState<HTMLElement | null>(null);

  const applyBalance = useCallback((payload: BalancePayload) => {
    if (typeof payload.credits !== "number") return false;
    const nextProvider = payload.provider ? payload.provider.toUpperCase() : "Provider";
    const nextFetchedAt = payload.fetchedAt || new Date().toISOString();
    setCredits(payload.credits);
    setProvider(nextProvider);
    setUpdatedAt(new Date(nextFetchedAt));
    setStale(Boolean(payload.stale || payload.cached));
    setError(payload.warning || null);
    setRetryAt(payload.retryAt ? new Date(payload.retryAt) : null);
    saveStoredBalance({ provider: nextProvider, credits: payload.credits, fetchedAt: nextFetchedAt });
    return true;
  }, []);

  const requestBalance = useCallback(async (force = false) => {
    if (retryAt && retryAt.getTime() > Date.now()) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(force ? "/api/provider-account?refresh=1" : "/api/provider-account", { cache: "no-store" });
      const payload = await response.json() as BalancePayload;
      if (payload.retryAt) setRetryAt(new Date(payload.retryAt));
      if (!response.ok || !applyBalance(payload)) throw new Error(payload.error || `provider_balance_${response.status}`);
    } catch (cause) {
      const stored = loadStoredBalance();
      if (stored) {
        setCredits(stored.credits);
        setProvider(stored.provider);
        setUpdatedAt(new Date(stored.fetchedAt));
        setStale(true);
      }
      setError(cause instanceof Error ? cause.message : "balance_unavailable");
    } finally {
      setLoading(false);
    }
  }, [applyBalance, retryAt]);

  useEffect(() => { setTopbarHost(document.querySelector<HTMLElement>(".canvasTopActions")); }, []);
  useEffect(() => { void requestBalance(false); }, [requestBalance]);

  useEffect(() => {
    if (!retryAt) return;
    const delay = retryAt.getTime() - Date.now();
    if (delay <= 0) { setRetryAt(null); return; }
    const timer = window.setTimeout(() => setRetryAt(null), delay + 250);
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  const unavailable = credits === null;
  const coolingDown = Boolean(retryAt && retryAt.getTime() > Date.now());
  const errorText = readableError(error, retryAt);
  const statusLabel = loading ? "consultando" : coolingDown ? "aguarde" : unavailable ? "sem saldo" : stale ? "último saldo" : "ao vivo";

  const card = (
    <aside data-provider-credits-card className={`providerCreditsCard ${unavailable ? "isUnavailable" : ""}`} aria-live="polite">
      <div className="providerCreditsHead">
        <div className="providerCreditsLabel">Créditos {provider}</div>
        <div className={`providerCreditsLive ${unavailable ? "offline" : stale ? "stale" : ""}`}><i /><span>{statusLabel}</span></div>
      </div>
      <div className={`providerCreditsValue ${unavailable ? "providerCreditsValueEmpty" : ""}`}>
        {credits === null ? "" : formatCredits(credits)}
        {credits !== null && <span> créditos</span>}
      </div>
      <div className="providerCreditsMeta">
        <span title={error || undefined}>
          {loading ? "consultando provider…" : errorText || (updatedAt ? `${stale ? "último saldo" : "atualizado"} · ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "sem leitura ainda")}
        </span>
        <button type="button" onClick={() => void requestBalance(true)} disabled={loading || coolingDown}>{loading ? "..." : "Atualizar"}</button>
      </div>
      {credits !== null && <div className="providerCreditsFoot">Saldo disponível para gerações</div>}
    </aside>
  );

  return topbarHost ? createPortal(card, topbarHost) : null;
}
