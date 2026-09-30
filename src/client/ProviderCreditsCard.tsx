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
const POLL_MS = 5 * 60_000;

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
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function ProviderCreditsCard() {
  const initial = useMemo(() => loadStoredBalance(), []);
  const [credits, setCredits] = useState<number | null>(initial?.credits ?? null);
  const [provider, setProvider] = useState(initial?.provider ?? "Provider");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(initial ? new Date(initial.fetchedAt) : null);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(Boolean(initial));

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/provider-account");
      const payload = await response.json() as BalancePayload;
      if (!response.ok || typeof payload.credits !== "number") {
        throw new Error(payload.error || "balance_unavailable");
      }
      const nextProvider = payload.provider ? payload.provider.toUpperCase() : "Provider";
      const nextFetchedAt = payload.fetchedAt || new Date().toISOString();
      setCredits(payload.credits);
      setProvider(nextProvider);
      setUpdatedAt(new Date(nextFetchedAt));
      setStale(Boolean(payload.stale));
      setError(payload.stale ? (payload.warning || "saldo_temporariamente_em_cache") : null);
      saveStoredBalance({ provider: nextProvider, credits: payload.credits, fetchedAt: nextFetchedAt });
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
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const unavailable = credits === null && Boolean(error);
  const statusLabel = loading && credits === null
    ? "consultando"
    : unavailable
      ? "sem conexão"
      : stale
        ? "último saldo"
        : "ao vivo";

  return (
    <aside data-provider-credits-card className={`providerCreditsCard ${unavailable ? "isUnavailable" : ""}`} aria-live="polite">
      <div className="providerCreditsHead">
        <div className="providerCreditsLabel">Créditos {provider}</div>
        <div className={`providerCreditsLive ${unavailable ? "offline" : stale ? "stale" : ""}`}>
          <i />
          <span>{statusLabel}</span>
        </div>
      </div>
      {credits === null ? (
        <div className="providerCreditsValue providerCreditsValueEmpty">Saldo indisponível</div>
      ) : (
        <div className="providerCreditsValue">
          {formatCredits(credits)} <span>créditos</span>
        </div>
      )}
      <div className="providerCreditsMeta">
        <span title={error || undefined}>
          {loading && credits === null
            ? "consultando provider…"
            : stale && updatedAt
              ? `último saldo · ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
              : updatedAt
                ? `atualizado ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                : unavailable
                  ? "tente atualizar em instantes"
                  : "ao vivo"}
        </span>
        <button type="button" onClick={() => void refresh()} disabled={loading}>Atualizar</button>
      </div>
      {credits !== null && <div className="providerCreditsFoot">Saldo disponível para gerações</div>}
    </aside>
  );
}
