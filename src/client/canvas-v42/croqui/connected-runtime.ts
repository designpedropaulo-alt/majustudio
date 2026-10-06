import type { V42BoardSnapshot, V42Result } from "../canvas-v42-adapter";
import { formatV42Credits, v42GenerationCount } from "../v42-generation-config";
import { V42CroquiRuntimeBridge, type CroquiRuntimeState } from "./runtime-bridge";
import { bindRealSettingsControls, hydratePersistedGenerationConfigs, paintCreditEstimates } from "./settings-runtime";
import { hydrateCroqui, readCroquiSnapshot, type CroquiApi, type CroquiAsset } from "./dom-adapter";
import { buildCroquiResourceCatalog } from "./resource-catalog";
import { addResourceToSnapshot, attachResourceToPrompt } from "./resource-actions";
import type { V42UploadedAsset } from "../canvas-v42-upload";

const params = new URLSearchParams(window.location.search);
const projectId = (params.get("projectId") ?? "").trim();
const embedded = params.get("embedded") === "1";
const api = window.__V42_CROQUI_API__ as CroquiApi | undefined;
const NAVIGATION_KEY = "majustudio-navigation-v1";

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

function uploadedAssetForCanvas(asset: V42UploadedAsset): CroquiAsset {
  return {
    id: `upload:${asset.assetId}`,
    assetId: asset.assetId,
    name: asset.name,
    type: asset.mediaKind,
    mediaKind: asset.mediaKind,
    cat: "resultados",
    cats: ["resultados"],
    origin: "Upload direto",
    cls: "upload",
    url: asset.assetUrl,
    source: "library",
    sourceType: "upload",
  };
}

function activeResult(snapshot: V42BoardSnapshot, nodeId: string): V42Result | null {
  const node = snapshot.nodes.find((candidate) => candidate.id === nodeId);
  if (!node?.results.length) return null;
  return node.results[node.activeResultIndex] ?? node.results.at(-1) ?? null;
}

async function refreshProviderCredits(croqui: CroquiApi, announce = false) {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".topBtn")]
    .find((candidate) => candidate.textContent?.trim().startsWith("Créditos"));
  if (!button) return;
  try {
    const response = await fetch("/api/provider-account", { cache: "no-store" });
    const payload = await response.json() as { credits?: number; fetchedAt?: string; stale?: boolean; warning?: string; error?: string };
    if (!response.ok || typeof payload.credits !== "number") {
      button.textContent = "Créditos";
      button.title = payload.error || "Saldo do provider indisponível";
      if (announce) croqui.showToast("Não foi possível consultar o saldo do provider");
      return;
    }
    button.textContent = `Créditos · ${formatV42Credits(payload.credits)}`;
    button.title = payload.stale
      ? "Saldo PoYo em cache; o provider limitou a atualização recente."
      : "Saldo real disponível no provider PoYo.";
    if (announce) croqui.showToast(`Saldo PoYo: ${formatV42Credits(payload.credits)} créditos`);
  } catch (error) {
    console.error("v42 provider credits", error);
    button.textContent = "Créditos";
    button.title = "Saldo do provider indisponível";
    if (announce) croqui.showToast("Não foi possível consultar o saldo do provider");
  }
}

async function bindProviderCredits(croqui: CroquiApi) {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".topBtn")]
    .find((candidate) => candidate.textContent?.trim() === "Créditos");
  if (!button) return;
  if (!button.dataset.v42CreditsBound) {
    button.dataset.v42CreditsBound = "1";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      void refreshProviderCredits(croqui, true);
    });
  }
  await refreshProviderCredits(croqui, false);
}

async function bindProjectChrome() {
  try {
    const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { cache: "no-store" });
    if (response.ok) {
      const payload = await response.json() as { project?: { name?: string } };
      const projectName = payload.project?.name?.trim();
      if (projectName) {
        const label = document.querySelector<HTMLElement>(".project strong");
        if (label) label.textContent = projectName;
      }
    }
  } catch (error) {
    console.error("v42 project chrome", error);
  }

  const back = [...document.querySelectorAll<HTMLButtonElement>(".topBtn")]
    .find((button) => button.textContent?.trim() === "Voltar");
  back?.addEventListener("click", () => {
    if (embedded && window.parent !== window) {
      window.parent.postMessage({ type: "majustudio:v42-back" }, window.location.origin);
      return;
    }
    localStorage.setItem(NAVIGATION_KEY, JSON.stringify({ page: "projects", projectId: null }));
    window.location.assign("/");
  });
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
    await bindProjectChrome();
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
  await bindProjectChrome();
  await bindProviderCredits(api);
  api.showToast("Projeto conectado");

  const scheduleCreditPaint = () => window.requestAnimationFrame(() => paintCreditEstimates(api, state));
  document.addEventListener("click", scheduleCreditPaint);
  document.addEventListener("input", scheduleCreditPaint);
  document.addEventListener("change", scheduleCreditPaint);
  window.addEventListener("majustudio:v42-config-change", async (event) => {
    const nodeId = (event as CustomEvent<{ nodeId?: string }>).detail?.nodeId;
    if (!nodeId) return;
    try {
      state = await runtime.saveNodeGenerationConfig(nodeId, api.getManualConfig(nodeId) ?? {});
      scheduleCreditPaint();
    } catch (error) {
      console.error("v42 config persistence", error);
      api.showToast("Não foi possível salvar a configuração do modelo");
    }
  });

  let timer = 0;
  const scheduleSave = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      try {
        state = await runtime.saveSnapshot(readCroquiSnapshot(api, state.snapshot));
      } catch (error) {
        console.error("v42 autosave", error);
        api.showToast("Falha ao salvar");
      }
    }, 450);
  };
  document.addEventListener("pointerup", scheduleSave, true);
  document.addEventListener("input", (event) => {
    if ((event.target as Element | null)?.closest?.(".promptNode")) scheduleSave();
  }, true);

  document.getElementById("openCanvas")?.addEventListener("click", async (event) => {
    event.preventDefault();
    
    const selected = api.getSelectedAsset();
    if (!selected) return api.showToast("Selecione um recurso");
    try {
      const current = readCroquiSnapshot(api, state.snapshot);
      const prepared = addResourceToSnapshot(current, selected);
      state = await runtime.saveSnapshot(prepared.snapshot);
      refresh();
      document.getElementById("closeSel")?.click();
      api.showToast(selected.type === "dna" ? "DNA adicionado ao Canvas" : "Recurso adicionado ao Canvas");
    } catch (error) {
      console.error("v42 open resource", error);
      api.showToast("Não foi possível adicionar o recurso");
    }
  }, true);

  document.getElementById("addPrompt")?.addEventListener("click", async (event) => {
    event.preventDefault();
    
    const selected = api.getSelectedAsset();
    if (!selected) return api.showToast("Selecione um recurso");
    try {
      const current = readCroquiSnapshot(api, state.snapshot);
      const prepared = attachResourceToPrompt(current, selected, api.getActiveManualNodeId());
      state = await runtime.saveSnapshot(prepared.snapshot);
      refresh();
      document.getElementById("closeSel")?.click();
      api.showToast(selected.type === "dna" ? "DNA conectado ao prompt" : "Referência conectada ao prompt");
    } catch (error) {
      console.error("v42 attach resource", error);
      api.showToast("Não foi possível conectar o recurso");
    }
  }, true);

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

  const palettePicker = document.createElement("input");
  palettePicker.type = "file";
  palettePicker.accept = "image/*,video/*";
  palettePicker.multiple = true;
  palettePicker.hidden = true;
  document.body.appendChild(palettePicker);
  document.getElementById("uploadBtn")?.addEventListener("click", (event) => {
    event.preventDefault();
    
    palettePicker.click();
  }, true);
  palettePicker.addEventListener("change", async () => {
    const files = [...(palettePicker.files ?? [])];
    palettePicker.value = "";
    if (!files.length) return;
    try {
      const uploaded = await runtime.upload(files);
      let snapshot = readCroquiSnapshot(api, state.snapshot);
      uploaded.forEach((asset, index) => {
        const prepared = addResourceToSnapshot(
          snapshot,
          uploadedAssetForCanvas(asset),
          { x: 120 + index * 34, y: 100 + index * 28 },
        );
        snapshot = prepared.snapshot;
      });
      state = await runtime.saveSnapshot(snapshot);
      state = await runtime.refreshResources();
      refresh();
      scheduleCreditPaint();
      document.getElementById("closeSel")?.click();
      api.showToast(`${uploaded.length} arquivo(s) adicionado(s) ao Canvas`);
    } catch (error) {
      console.error("v42 upload", error);
      api.showToast("Falha no upload");
    }
  });

  const nodePicker = document.createElement("input");
  nodePicker.type = "file";
  nodePicker.hidden = true;
  document.body.appendChild(nodePicker);
  let nodeUploadTarget: { id: string; mode: "upload" | "refs" } | null = null;

  document.addEventListener("click", async (event) => {
    const target = event.target as Element | null;
    const node = target?.closest<HTMLElement>(".node");
    if (!node) return;
    const type = node.dataset.type;

    if (type === "multiref") {
      const removeButton = target?.closest<HTMLButtonElement>(".multiRefGroupRemove");
      if (removeButton) {
        event.preventDefault();
        const index = Number(removeButton.dataset.index);
        if (!Number.isInteger(index) || index < 0) return;
        try {
          let snapshot = readCroquiSnapshot(api, state.snapshot);
          let removed = false;
          snapshot = {
            ...snapshot,
            nodes: snapshot.nodes.map((candidate) => {
              if (candidate.id !== node.id || index >= candidate.refs.length) return candidate;
              removed = true;
              return { ...candidate, refs: candidate.refs.filter((_, refIndex) => refIndex !== index) };
            }),
          };
          if (!removed) return;
          state = await runtime.saveSnapshot(snapshot);
          refresh();
          api.showToast("Referência removida");
        } catch (error) {
          console.error("v42 reference remove", error);
          api.showToast("Falha ao remover referência");
        }
        return;
      }
    }

    const snapshotNode = state.snapshot.nodes.find((candidate) => candidate.id === node.id);
    const hasRefs = Boolean(snapshotNode?.refs.length);
    const explicitRefAdd = Boolean(target?.closest(".multiRefGroupAddCard,.multiRefFloatingAdd,.multiRefAddSolo"));
    const emptyRefPreview = !hasRefs && Boolean(target?.closest(".nodePreview"));
    const isRefTrigger = type === "multiref" && (explicitRefAdd || emptyRefPreview);
    const isUploadTrigger = type === "upload" && Boolean(target?.closest(".nodePreview"));
    if (!isRefTrigger && !isUploadTrigger) return;
    event.preventDefault();
    nodeUploadTarget = { id: node.id, mode: isRefTrigger ? "refs" : "upload" };
    nodePicker.accept = isRefTrigger ? "image/*" : "image/*,video/*";
    nodePicker.multiple = isRefTrigger;
    nodePicker.click();
  });

  nodePicker.addEventListener("change", async () => {
    const target = nodeUploadTarget;
    const files = [...(nodePicker.files ?? [])];
    nodePicker.value = "";
    nodeUploadTarget = null;
    if (!target || !files.length) return;
    try {
      const uploaded = await runtime.upload(files);
      let snapshot = readCroquiSnapshot(api, state.snapshot);
      snapshot = {
        ...snapshot,
        nodes: snapshot.nodes.map((node) => {
          if (node.id !== target.id) return node;
          if (target.mode === "refs") {
            const existing = new Set(node.refs.map((ref) => ref.assetId));
            return {
              ...node,
              refs: [...node.refs, ...uploaded
                .filter((asset) => asset.mediaKind === "image" && !existing.has(asset.assetId))
                .map((asset) => ({ id: asset.id, assetId: asset.assetId, assetUrl: asset.assetUrl }))],
            };
          }
          const asset = uploaded[0];
          return asset ? {
            ...node,
            results: [{ id: asset.id, assetId: asset.assetId, assetUrl: asset.assetUrl, mediaKind: asset.mediaKind }],
            activeResultIndex: 0,
          } : node;
        }),
      };
      state = await runtime.saveSnapshot(snapshot);
      state = await runtime.refreshResources();
      refresh();
      api.showToast(target.mode === "refs" ? "Referências adicionadas" : "Upload adicionado ao node");
    } catch (error) {
      console.error("v42 node upload", error);
      api.showToast("Falha no upload");
    }
  });

  document.addEventListener("click", async (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("[data-menu],[data-tool]");
    if (!button) return;
    const action = button.dataset.menu ?? button.dataset.tool;
    if (!action || action === "menu") return;
    const node = button.closest<HTMLElement>(".node");
    if (!node) return;
    const result = activeResult(state.snapshot, node.id);
    if (!result) return;
    event.preventDefault();
    try {
      if (action === "favorite") {
        if (result.assetId) state = await runtime.favorite(result.assetId, true);
        api.showToast("Favoritado");
        return;
      }
      if (action === "download") {
        if (result.assetUrl) {
          const link = document.createElement("a");
          link.href = result.assetUrl;
          link.download = "";
          link.click();
        }
        return;
      }
      const mapped = action === "reuse" ? "variation" : action === "addPrompt" ? "reference" : action === "animate" ? "animate" : null;
      if (!mapped) {
        api.showToast("Ação ainda não conectada");
        return;
      }
      state = await runtime.actOnResult(result, mapped);
      refresh();
      api.showToast(mapped === "variation" ? "Variação preparada" : mapped === "reference" ? "Incluído no comando" : "Animação preparada");
    } catch (error) {
      console.error("v42 result action", error);
      api.showToast("Ação não concluída");
    }
  });
}

void start();
