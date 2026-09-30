import { useCallback, useEffect, useMemo, useState } from "react";
import "./canvas-v2.css";
import "./provider-credits.css";

type BalancePayload = {
  provider?: string;
  credits?: number;
  fetchedAt?: string;
  cached?: boolean;
  stale?: boolean;
  warning?: string;
  error?: string;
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

function readableError(error: string | null) {
  if (!error) return null;
  const match = error.match(/provider_balance_(\d{3})/);
  if (match) return `erro ${match[1]}`;
  if (error === "provider_not_configured") return "provider não configurado";
  if (error === "provider_balance_not_cached") return null;
  return "erro no saldo";
}

export function ProviderCreditsCard() {
  const initial = useMemo(() => loadStoredBalance(), []);
  const [credits, setCredits] = useState<number | null>(initial?.credits ?? null);
  const [provider, setProvider] = useState(initial?.provider ?? "Provider");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(initial ? new Date(initial.fetchedAt) : null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(Boolean(initial));

  const applyBalance = useCallback((payload: BalancePayload) => {
    if (typeof payload.credits !== "number") return false;
    const nextProvider = payload.provider ? payload.provider.toUpperCase() : "Provider";
    const nextFetchedAt = payload.fetchedAt || new Date().toISOString();
    setCredits(payload.credits);
    setProvider(nextProvider);
    setUpdatedAt(new Date(nextFetchedAt));
    setStale(Boolean(payload.stale || payload.cached));
    setError(payload.warning || null);
    saveStoredBalance({ provider: nextProvider, credits: payload.credits, fetchedAt: nextFetchedAt });
    return true;
  }, []);

  const loadCached = useCallback(async () => {
    try {
      const response = await fetch("/api/provider-account?cached=1");
      const payload = await response.json() as BalancePayload;
      if (response.ok && applyBalance(payload)) return;
      if (!initial) setError(payload.error || "provider_balance_not_cached");
    } catch {
      if (!initial) setError("provider_balance_cache_unavailable");
    }
  }, [applyBalance, initial]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/provider-account?refresh=1", { cache: "no-store" });
      const payload = await response.json() as BalancePayload;
      if (!response.ok || !applyBalance(payload)) throw new Error(payload.error || "balance_unavailable");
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
  }, [applyBalance]);

  useEffect(() => { void loadCached(); }, [loadCached]);

  const unavailable = credits === null;
  const errorText = readableError(error);
  const statusLabel = loading ? "consultando" : unavailable ? "sem saldo" : stale ? "último saldo" : "ao vivo";

  return (
    <aside data-provider-credits-card className={`providerCreditsCard ${unavailable ? "isUnavailable" : ""}`} aria-live="polite">
      <div className="providerCreditsHead">
        <div className="providerCreditsLabel">Créditos {provider}</div>
        <div className={`providerCreditsLive ${unavailable ? "offline" : stale ? "stale" : ""}`}><i /><span>{statusLabel}</span></div>
      </div>
      {credits === null ? (
        <div className="providerCreditsValue providerCreditsValueEmpty">Saldo indisponível</div>
      ) : (
        <div className="providerCreditsValue">{formatCredits(credits)} <span>créditos</span></div>
      )}
      <div className="providerCreditsMeta">
        <span title={error || undefined}>
          {loading ? "consultando provider…" : errorText || (updatedAt ? `${stale ? "último saldo" : "atualizado"} · ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "clique em Atualizar")}
        </span>
        <button type="button" onClick={() => void refresh()} disabled={loading}>{loading ? "..." : "Atualizar"}</button>
      </div>
      {credits !== null && <div className="providerCreditsFoot">Saldo disponível para gerações</div>}
    </aside>
  );
}
