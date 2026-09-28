import { useCallback, useEffect, useState, type CSSProperties } from "react";

type BalancePayload = {
  provider?: string;
  credits?: number;
  fetchedAt?: string;
  error?: string;
};

const POLL_MS = 15_000;

const cardStyle: CSSProperties = {
  position: "fixed",
  right: 18,
  bottom: 18,
  zIndex: 10000,
  width: 220,
  padding: "13px 14px",
  border: "1px solid var(--line)",
  borderRadius: 16,
  background: "color-mix(in srgb, var(--surface) 94%, transparent)",
  color: "var(--text)",
  boxShadow: "0 14px 40px rgba(0,0,0,.14)",
  backdropFilter: "blur(16px)",
  fontFamily: "inherit",
  userSelect: "none",
};

const rowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
};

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
    <aside data-provider-credits-card style={cardStyle} aria-live="polite">
      <div style={rowStyle}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", opacity: .62 }}>
          Créditos {provider}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, opacity: .66 }}>
          <i style={{ width: 7, height: 7, borderRadius: 999, background: error ? "#b55a52" : "#45a36a", display: "block" }} />
          <span>{error ? "indisponível" : "ao vivo"}</span>
        </div>
      </div>
      <div style={{ marginTop: 5, fontSize: 25, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-.03em" }}>
        {credits === null ? "—" : formatCredits(credits)} <span style={{ fontSize: 11, fontWeight: 500, letterSpacing: 0, opacity: .58 }}>créditos</span>
      </div>
      <div style={{ ...rowStyle, marginTop: 9, fontSize: 10, opacity: .64 }}>
        <span title={error || undefined}>
          {loading
            ? "atualizando…"
            : error
              ? error
              : updatedAt
                ? `atualizado ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                : "ao vivo"}
        </span>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          style={{ border: 0, background: "transparent", color: "inherit", font: "inherit", padding: 0, cursor: "pointer" }}
        >
          Atualizar
        </button>
      </div>
    </aside>
  );
}
