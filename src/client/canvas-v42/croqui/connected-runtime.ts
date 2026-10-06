import { V42CroquiRuntimeBridge, type CroquiRuntimeState } from "./runtime-bridge";
import { bindProviderCredits, bindProjectChrome } from "./project-chrome";
import { bindRuntimePersistence } from "./persistence-runtime";
import { bindRealSettingsControls, hydratePersistedGenerationConfigs, paintCreditEstimates } from "./settings-runtime";
import { hydrateCroqui, type CroquiApi } from "./dom-adapter";
import { bindGenerationRuntime } from "./generation-runtime";
import { bindCanvasKeyboardShortcuts } from "./keyboard-runtime";
import { bindResourceInteractions } from "./resource-interactions";
import { buildCroquiResourceCatalog } from "./resource-catalog";
import { clearResourcePanel, renderRealResources, withCanonicalDnaMedia } from "./resource-runtime-state";

const params = new URLSearchParams(window.location.search);
const projectId = (params.get("projectId") ?? "").trim();
const embedded = params.get("embedded") === "1";
const api = window.__V42_CROQUI_API__ as CroquiApi | undefined;

async function start() {
  if (!api || !projectId) return;
  let settingsState: CroquiRuntimeState | null = null;
  bindRealSettingsControls(api, () => settingsState);
  clearResourcePanel();
  const runtime = new V42CroquiRuntimeBridge(projectId);
  let state: Awaited<ReturnType<V42CroquiRuntimeBridge["load"]>>;
  try {
    state = await runtime.load();
    settingsState = state;
    const migrated = withCanonicalDnaMedia(state);
    if (migrated.changed) state = await runtime.saveSnapshot(migrated.state.snapshot);
    else state = migrated.state;
  } catch (error) {
    console.error("v42 bootstrap", error);
    clearResourcePanel("Falha ao carregar recursos do projeto");
    await bindProjectChrome(projectId, embedded);
    api.showToast("Falha ao conectar recursos reais");
    return;
  }
  const refresh = () => {
    hydrateCroqui(api, state.snapshot);
    hydratePersistedGenerationConfigs(api, state);
    renderRealResources(api, buildCroquiResourceCatalog(state.resources));
    window.requestAnimationFrame(() => paintCreditEstimates(api, state));
  };
  refresh();
  await bindProjectChrome(projectId, embedded);
  await bindProviderCredits(api);
  api.showToast("Projeto conectado");

  const scheduleCreditPaint = () => window.requestAnimationFrame(() => paintCreditEstimates(api, state));
  document.addEventListener("click", scheduleCreditPaint);
  document.addEventListener("input", scheduleCreditPaint);
  document.addEventListener("change", scheduleCreditPaint);
  bindRuntimePersistence({
    croqui: api,
    runtime,
    getState: () => state,
    setState: (next) => { state = next; },
    scheduleCreditPaint,
  });

  bindGenerationRuntime({
    croqui: api,
    runtime,
    getState: () => state,
    setState: (next) => { state = next; },
    refresh,
  });

  bindResourceInteractions({
    croqui: api,
    runtime,
    getState: () => state,
    setState: (next) => { state = next; },
    refresh,
    scheduleCreditPaint,
  });

  bindCanvasKeyboardShortcuts({
    croqui: api,
    runtime,
    getState: () => state,
    setState: (next) => { state = next; },
    refresh,
  });

}

void start();
