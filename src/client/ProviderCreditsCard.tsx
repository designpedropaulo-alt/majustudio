import { useCallback, useEffect, useState } from "react";
import "./provider-credits.css";

type BalancePayload = {
  provider?: string;
  credits?: number;
  fetchedAt?: string;
  error?: string;
};

type CanvasRuntimeDiagnostics = {
  domNodes: number;
  worldChildren: number;
  emptyState: boolean;
  worldTransform: string;
  worldRect: string;
  firstNode: string;
  firstNodeStyle: string;
  firstNodeRect: string;
  nodeTopmost: string;
  paletteStyle: string;
  paletteRect: string;
  paletteTopmost: string;
  viewportRect: string;
  storedBoards: string;
};

const POLL_MS = 15_000;

function formatCredits(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function rectLabel(element: Element | null) {
  if (!element) return "missing";
  const rect = element.getBoundingClientRect();
  return `${Math.round(rect.left)},${Math.round(rect.top)} ${Math.round(rect.width)}x${Math.round(rect.height)}`;
}

function styleLabel(element: Element | null) {
  if (!element) return "missing";
  const style = window.getComputedStyle(element);
  return `display=${style.display}; visibility=${style.visibility}; opacity=${style.opacity}; z=${style.zIndex}`;
}

function elementLabel(element: Element | null) {
  if (!element) return "none";
  const id = element.id ? `#${element.id}` : "";
  const classes = element.classList.length ? `.${Array.from(element.classList).join(".")}` : "";
  return `${element.tagName.toLowerCase()}${id}${classes}`;
}

function topmostAtCenter(element: Element | null) {
  if (!element) return "missing";
  const rect = element.getBoundingClientRect();
  const x = Math.max(0, Math.min(window.innerWidth - 1, rect.left + rect.width / 2));
  const y = Math.max(0, Math.min(window.innerHeight - 1, rect.top + rect.height / 2));
  return `${Math.round(x)},${Math.round(y)} → ${elementLabel(document.elementFromPoint(x, y))}`;
}

function storedCanvasBoardsLabel() {
  try {
    const boards: string[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("majustudio-canvas:")) continue;
      try {
        const raw = JSON.parse(localStorage.getItem(key) || "null") as { nodes?: unknown[]; viewport?: { x?: number; y?: number; zoom?: number } } | null;
        const id = key.slice("majustudio-canvas:".length, "majustudio-canvas:".length + 8);
        const viewport = raw?.viewport;
        boards.push(`${id}:${Array.isArray(raw?.nodes) ? raw.nodes.length : "?"}@${typeof viewport?.zoom === "number" ? viewport.zoom.toFixed(2) : "?"}`);
      } catch {
        boards.push(`${key.slice("majustudio-canvas:".length, "majustudio-canvas:".length + 8)}:parse-error`);
      }
    }
    return boards.length ? boards.join(" | ") : "none";
  } catch {
    return "unavailable";
  }
}

export function ProviderCreditsCard() {
  const [credits, setCredits] = useState<number | null>(null);
  const [provider, setProvider] = useState("Provider");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canvasDiagnostics, setCanvasDiagnostics] = useState<CanvasRuntimeDiagnostics | null>(null);
  const debugEnabled = new URLSearchParams(window.location.search).get("canvasDebug") === "1";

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

  const refreshCanvasDiagnostics = useCallback(() => {
    if (!debugEnabled) return;
    const world = document.querySelector<HTMLElement>(".canvasWorld");
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-canvas-node-id]"));
    const firstNode = nodes[0] ?? null;
    const palette = document.querySelector<HTMLElement>(".canvasPalette");
    const viewport = document.querySelector<HTMLElement>(".canvasViewport");
    const worldStyle = world ? window.getComputedStyle(world) : null;
    setCanvasDiagnostics({
      domNodes: nodes.length,
      worldChildren: world?.childElementCount ?? 0,
      emptyState: Boolean(document.querySelector(".canvasEmptyState")),
      worldTransform: worldStyle?.transform ?? "missing",
      worldRect: rectLabel(world),
      firstNode: firstNode?.dataset.canvasNodeId?.slice(0, 8) ?? "missing",
      firstNodeStyle: styleLabel(firstNode),
      firstNodeRect: rectLabel(firstNode),
      nodeTopmost: topmostAtCenter(firstNode),
      paletteStyle: styleLabel(palette),
      paletteRect: rectLabel(palette),
      paletteTopmost: topmostAtCenter(palette),
      viewportRect: rectLabel(viewport),
      storedBoards: storedCanvasBoardsLabel(),
    });
  }, [debugEnabled]);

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

  useEffect(() => {
    if (!debugEnabled) return;
    const frame = window.requestAnimationFrame(refreshCanvasDiagnostics);
    const timer = window.setInterval(refreshCanvasDiagnostics, 1_000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [debugEnabled, refreshCanvasDiagnostics]);

  return (
    <aside data-provider-credits-card className={`providerCreditsCard ${debugEnabled ? "debugging" : ""}`} aria-live="polite">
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
      {debugEnabled && <div className="canvasRuntimeDebug" data-canvas-runtime-debug>
        <strong>CANVAS RUNTIME DEBUG</strong>
        {canvasDiagnostics ? <>
          <span>DOM nodes: {canvasDiagnostics.domNodes} · world children: {canvasDiagnostics.worldChildren} · empty: {String(canvasDiagnostics.emptyState)}</span>
          <span>world transform: {canvasDiagnostics.worldTransform}</span>
          <span>world rect: {canvasDiagnostics.worldRect}</span>
          <span>first node: {canvasDiagnostics.firstNode}</span>
          <span>node style: {canvasDiagnostics.firstNodeStyle}</span>
          <span>node rect: {canvasDiagnostics.firstNodeRect}</span>
          <span>node topmost: {canvasDiagnostics.nodeTopmost}</span>
          <span>palette style: {canvasDiagnostics.paletteStyle}</span>
          <span>palette rect: {canvasDiagnostics.paletteRect}</span>
          <span>palette topmost: {canvasDiagnostics.paletteTopmost}</span>
          <span>viewport rect: {canvasDiagnostics.viewportRect}</span>
          <span>storage: {canvasDiagnostics.storedBoards}</span>
        </> : <span>coletando…</span>}
      </div>}
    </aside>
  );
}
