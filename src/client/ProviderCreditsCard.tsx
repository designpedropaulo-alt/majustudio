import { useCallback, useEffect, useState } from "react";
import "./provider-credits.css";
import "./canvas-final.css";
import "./canvas-sidebar-cards.css";
import "./canvas-node-readability.css";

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
  const [error, setError] = useState<string | null>(null);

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
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "balance_unavailable");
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
    <aside data-provider-credits-card className="providerCreditsCard" aria-live="polite">
      <div className="providerCreditsHead">
        <div className="providerCreditsLabel">Créditos {provider}</div>
        <div className={`providerCreditsLive ${error ? "error" : ""}`}>
          <i />
          <span>{error ? "indisponível" : "ao vivo"}</span>
        </div>
      </div>
      <div className="providerCreditsValue">
        {credits === null ? "—" : formatCredits(credits)} <span>créditos</span>
      </div>
      <div className="providerCreditsMeta">
        <span title={error || undefined}>
          {loading
            ? "atualizando…"
            : error
              ? error
              : updatedAt
                ? `atualizado ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                : "ao vivo"}
        </span>
        <button type="button" onClick={() => void refresh()} disabled={loading}>Atualizar</button>
      </div>
      <div className="providerCreditsFoot">Saldo disponível para gerações</div>
    </aside>
  );
}
