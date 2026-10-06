import { v42GenerationCount } from "../v42-generation-config";
import { V42CroquiRuntimeBridge, type CroquiRuntimeState } from "./runtime-bridge";
import { bindProviderCredits, bindProjectChrome } from "./project-chrome";
import { bindRuntimePersistence } from "./persistence-runtime";
import { bindRealSettingsControls, hydratePersistedGenerationConfigs, paintCreditEstimates } from "./settings-runtime";
import { hydrateCroqui, readCroquiSnapshot, type CroquiApi, type CroquiAsset } from "./dom-adapter";
import { bindResourceInteractions } from "./resource-interactions";
import { buildCroquiResourceCatalog } from "./resource-catalog";

const params = new URLSearchParams(window.location.search);
const projectId = (params.get("projectId") ?? "").trim();
const embedded = params.get("embedded") === "1";
const api = window.__V42_CROQUI_API__ as CroquiApi | undefined;

function setResourcePanelAvailability(hasAssets: boolean) {
  const visual = document.getElementById("previewVisual");
  if (visual) visual.style.display = hasAssets ? "" : "none";
  for (const id of ["openCanvas", "addPrompt"]) {
    const button = document.getElementById(id) as HTMLButtonElement | null;
    if (button) button.disabled = !hasAssets;
  }
}

function clearResourcePanel(message = "Carregando recursos reais…") {
  document.getElementById("assetList")?.replaceChildren();
  const visual = document.getElementById("previewVisual");
  if (visual) {
    visual.replaceChildren();
    visual.removeAttribute("style");
  }
  setResourcePanelAvailability(false);
  const title = document.getElementById("previewTitle");
  if (title) title.textContent = message;
  const type = document.getElementById("previewType");
  if (type) type.textContent = "";
}

function renderRealResources(croqui: CroquiApi, assets: CroquiAsset[]) {
  document.getElementById("assetList")?.replaceChildren();
  setResourcePanelAvailability(assets.length > 0);
  croqui.setAssets(assets);
  if (!assets.length) clearResourcePanel("Nenhum recurso real disponível");
  else setResourcePanelAvailability(true);
}

function withCanonicalDnaMedia(state: CroquiRuntimeState) {
  const board = state.resources.dna?.identityBoard;
  if (!board?.id || !board.url) return { state, changed: false };
  let changed = false;
  const nodes = state.snapshot.nodes.map((node) => {
    if (node.kind !== "dna" || node.results.some((result) => result.assetId && result.assetUrl)) return node;
    changed = true;
    return {
      ...node,
      results: [{
        id: `resource_dna:${board.id}`,
        assetId: board.id,
        assetUrl: board.url,
        mediaKind: "image" as const,
        status: "ready",
      }],
      activeResultIndex: 0,
    };
  });
  return changed
    ? { state: { ...state, snapshot: { ...state.snapshot, nodes } }, changed: true }
    : { state, changed: false };
}

async function start() {
  if (!api || !projectId) return;
  clearResourcePanel();
  const runtime = new V42CroquiRuntimeBridge(projectId);
  let state: Awaited<ReturnType<V42CroquiRuntimeBridge["load"]>>;
  try {
    state = await runtime.load();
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
  bindRealSettingsControls(api, () => state);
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

  document.getElementById("send")?.addEventListener("click", async (event) => {
    event.preventDefault();
    
    const create = api.getCreateState();
    if (create.mode !== "image") {
      api.showToast("Vídeo precisa de uma fonte. Use Animar em uma imagem ou conecte imagem/vídeo ao node de vídeo.");
      return;
    }
    if (!create.prompt.trim()) {
      api.showToast("Escreva um prompt para gerar");
      return;
    }
    try {
      api.setBusy(true);
      let snapshot = readCroquiSnapshot(api, state.snapshot);
      const id = `v42_image_${crypto.randomUUID()}`;
      snapshot = {
        ...snapshot,
        nodes: [...snapshot.nodes, {
          id,
          kind: "image",
          x: 110,
          y: 82,
          title: "Imagem",
          prompt: create.prompt,
          refs: [],
          results: [],
          activeResultIndex: 0,
        }],
      };
      state = await runtime.saveSnapshot(snapshot);
      hydrateCroqui(api, state.snapshot);
      const quantity = v42GenerationCount(create.config);
      state = await runtime.generateImage({
        sourceNodeId: id,
        snapshot: state.snapshot,
        quantity,
        config: create.config,
      });
      refresh();
      api.showToast("Geração concluída");
    } catch (error) {
      console.error("v42 generation", error);
      api.showToast("Falha na geração");
    } finally {
      api.setBusy(false);
    }
  }, true);

  document.querySelector(".nodeGenerateArrow")?.addEventListener("click", async (event) => {
    event.preventDefault();
    
    const nodeId = api.getActiveManualNodeId();
    if (!nodeId) return;
    const node = state.snapshot.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return;
    const config = api.getManualConfig(nodeId);
    if (node.kind === "image" && (!config || !String(config.prompt ?? "").trim())) {
      api.showToast("Escreva um prompt neste node");
      return;
    }
    if (node.kind !== "image" && node.kind !== "video") return;

    try {
      api.setBusy(true);
      const snapshot = readCroquiSnapshot(api, state.snapshot);
      if (node.kind === "video") {
        state = await runtime.generateVideo({ sourceNodeId: nodeId, snapshot, config });
        refresh();
        api.closeManualComposer();
        api.showToast(v42GenerationCount(config) > 1 ? `Vídeos concluídos · x${v42GenerationCount(config)}` : "Vídeo concluído");
        return;
      }

      state = await runtime.saveSnapshot(snapshot);
      const quantity = v42GenerationCount(config);
      state = await runtime.generateImage({
        sourceNodeId: nodeId,
        snapshot: state.snapshot,
        quantity,
        config: config ?? undefined,
      });
      refresh();
      api.closeManualComposer();
      api.showToast(quantity > 1 ? `Gerado no mesmo node · x${quantity} variações` : "Gerado no mesmo node");
    } catch (error) {
      console.error("v42 node generation", error);
      api.showToast("Falha na geração");
    } finally {
      api.setBusy(false);
    }
  }, true);

  bindResourceInteractions({
    croqui: api,
    runtime,
    getState: () => state,
    setState: (next) => { state = next; },
    refresh,
    scheduleCreditPaint,
  });

}

void start();
