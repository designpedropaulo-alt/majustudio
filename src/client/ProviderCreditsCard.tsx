import { useCallback, useEffect, useState } from "react";

type BalancePayload = {
  provider?: string;
  credits?: number;
  fetchedAt?: string;
  error?: string;
};

const POLL_MS = 15_000;

function formatCredits(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function ProviderCreditsCard() {
  const [credits, setCredits] = useState<number | null>(null);
  const [provider, setProvider] = useState("Provider");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/provider-account", { cache: "no-store" });
      const payload = await response.json() as BalancePayload;
      if (!response.ok || typeof payload.credits !== "number") {
        throw new Error(payload.error || "balance_unavailable");
      }
      setCredits(payload.credits);
      setProvider(payload.provider ? payload.provider.toUpperCase() : "Provider");
      setUpdatedAt(payload.fetchedAt ? new Date(payload.fetchedAt) : new Date());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    const onVisibility = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  return (
    <aside className={`providerCreditsCard ${error ? "error" : ""}`} aria-live="polite">
      <div className="providerCreditsTop">
        <div className="providerCreditsLabel">Créditos {provider}</div>
        <div className="providerCreditsLive"><i /><span>{error ? "indisponível" : "ao vivo"}</span></div>
      </div>
      <div className="providerCreditsValue">
        {credits === null ? "—" : formatCredits(credits)} <span>créditos</span>
      </div>
      <div className="providerCreditsBottom">
        <span>
          {loading
            ? "atualizando…"
            : error
              ? "saldo indisponível"
              : updatedAt
                ? `atualizado ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                : "ao vivo"}
        </span>
        <button type="button" onClick={() => void refresh()} disabled={loading}>Atualizar</button>
      </div>
    </aside>
  );
}
