import type { V42BoardSnapshot, V42Result } from "../canvas-v42-adapter";
import { V42CroquiRuntimeBridge } from "./runtime-bridge";
import { hydrateCroqui, readCroquiSnapshot, type CroquiApi, type CroquiAsset } from "./dom-adapter";
import { buildCroquiResourceCatalog } from "./resource-catalog";
import { addResourceToSnapshot, attachResourceToPrompt } from "./resource-actions";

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

function activeResult(snapshot: V42BoardSnapshot, nodeId: string): V42Result | null {
  const node = snapshot.nodes.find((candidate) => candidate.id === nodeId);
  if (!node?.results.length) return null;
  return node.results[node.activeResultIndex] ?? node.results.at(-1) ?? null;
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

async function start() {
  if (!api || !projectId) return;
  clearResourcePanel();
  const runtime = new V42CroquiRuntimeBridge(projectId);
  let state: Awaited<ReturnType<V42CroquiRuntimeBridge["load"]>>;
  try {
    state = await runtime.load();
  } catch (error) {
    console.error("v42 bootstrap", error);
    clearResourcePanel("Falha ao carregar recursos do projeto");
    await bindProjectChrome();
    api.showToast("Falha ao conectar recursos reais");
    return;
  }
  const refresh = () => {
    hydrateCroqui(api, state.snapshot);
    renderRealResources(api, buildCroquiResourceCatalog(state.resources));
  };
  refresh();
  await bindProjectChrome();
  api.showToast("Projeto conectado");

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
    event.stopImmediatePropagation();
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
    event.stopImmediatePropagation();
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
    event.stopImmediatePropagation();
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
      const quantity = Math.max(1, Math.min(4, Number(create.config.count ?? 1))) as 1 | 2 | 3 | 4;
      state = await runtime.generateImage({
        sourceNodeId: id,
        snapshot: state.snapshot,
        quantity,
        config: create.config as never,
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
    event.stopImmediatePropagation();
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
        api.showToast("Vídeo concluído");
        return;
      }

      state = await runtime.saveSnapshot(snapshot);
      const quantity = Math.max(1, Math.min(4, Number(config!.count ?? 1))) as 1 | 2 | 3 | 4;
      state = await runtime.generateImage({
        sourceNodeId: nodeId,
        snapshot: state.snapshot,
        quantity,
        config: config as never,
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
    event.stopImmediatePropagation();
    palettePicker.click();
  }, true);
  palettePicker.addEventListener("change", async () => {
    const files = [...(palettePicker.files ?? [])];
    palettePicker.value = "";
    if (!files.length) return;
    try {
      const uploaded = await runtime.upload(files);
      state = runtime.state;
      renderRealResources(api, buildCroquiResourceCatalog(state.resources));
      api.showToast(`${uploaded.length} arquivo(s) enviado(s)`);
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

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const node = target?.closest<HTMLElement>(".node");
    if (!node) return;
    const type = node.dataset.type;
    const isRefTrigger = type === "multiref" && Boolean(target?.closest(".nodePreview,.multiRefFloatingAdd,.multiRefAddSolo"));
    const isUploadTrigger = type === "upload" && Boolean(target?.closest(".nodePreview"));
    if (!isRefTrigger && !isUploadTrigger) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    nodeUploadTarget = { id: node.id, mode: isRefTrigger ? "refs" : "upload" };
    nodePicker.accept = isRefTrigger ? "image/*" : "image/*,video/*";
    nodePicker.multiple = isRefTrigger;
    nodePicker.click();
  }, true);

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
    event.stopImmediatePropagation();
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
  }, true);
}

void start();
