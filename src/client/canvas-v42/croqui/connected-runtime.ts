import type { V42BoardSnapshot, V42Result } from "../canvas-v42-adapter";
import { IMAGE_MODELS, type ImageModel } from "../../../shared/image-generation-config";
import { IMAGE_ANIMATION_MODELS, imageAnimationModelLabel, type ImageAnimationModel } from "../../../shared/image-animation-config";
import {
  estimateV42AnimationCredits,
  estimateV42ImageCredits,
  estimateV42MotionCredits,
  formatV42Credits,
  v42GenerationCount,
} from "../v42-generation-config";
import { V42CroquiRuntimeBridge, type CroquiRuntimeState } from "./runtime-bridge";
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

function connectedReferenceCount(state: CroquiRuntimeState, targetId: string) {
  const nodeMap = new Map(state.board.nodes.map((node) => [node.id, node]));
  const ids = new Set<string>();
  const target = nodeMap.get(targetId);
  if (target?.identity === "maju") {
    const canonical = state.resources.dna?.identityBoard?.id;
    if (canonical) ids.add(canonical);
  }
  for (const edge of state.board.edges) {
    if (edge.target !== targetId || edge.role === "prompt" || edge.role === "result") continue;
    const source = nodeMap.get(edge.source);
    if (!source) continue;
    if (source.kind === "dna") {
      const canonical = state.resources.dna?.identityBoard?.id;
      if (canonical) ids.add(canonical);
      continue;
    }
    for (const item of source.referenceItems ?? []) if (item.assetId) ids.add(item.assetId);
    for (const item of source.resultItems ?? []) if (item.assetId) ids.add(item.assetId);
    if (source.assetId) ids.add(source.assetId);
  }
  return ids.size;
}

function motionSourceDuration(state: CroquiRuntimeState, targetId: string) {
  const sourceEdge = state.board.edges.find((edge) => edge.target === targetId && edge.role === "source");
  if (!sourceEdge) return null;
  const source = state.board.nodes.find((node) => node.id === sourceEdge.source);
  if (!source) return null;
  if (typeof source.videoDurationSeconds === "number" && source.videoDurationSeconds > 0) return source.videoDurationSeconds;
  if (!source.assetId) return null;
  const library = state.resources.assets.find((asset) => asset.id === source.assetId);
  return typeof library?.durationSeconds === "number" && library.durationSeconds > 0 ? library.durationSeconds : null;
}

function creditSentence(credits: number, count: number, references: number) {
  const qty = count > 1 ? ` · x${count}` : "";
  const refs = references > 0 ? ` · ${references} ref${references === 1 ? "" : "s"} incluída${references === 1 ? "" : "s"}` : "";
  return `Estimado <strong>${formatV42Credits(credits)} créditos</strong>${qty}${refs}`;
}

function imageModelLabel(model: ImageModel) {
  return model === "gpt-image-2.5-sunburst" ? "GPT Image 2.5 · Sunburst" : "GPT Image 2.5 · Flare";
}

function ensureGlobalModelControl(croqui: CroquiApi) {
  const button = document.querySelector<HTMLButtonElement>(".createSettings .modelSelectBtn");
  if (!button) return;
  const create = croqui.getCreateState();
  const label = button.querySelector<HTMLElement>("span") ?? button;
  if (create.mode !== "image") {
    label.textContent = "Vídeo · use Animar ou Replicar";
    button.title = "A geração de vídeo precisa de uma imagem/vídeo fonte no Canvas.";
    if (!button.dataset.v42ModelBound) {
      button.dataset.v42ModelBound = "1";
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        const state = croqui.getCreateState();
        if (state.mode !== "image") {
          croqui.showToast("Para vídeo, use Animar em uma imagem ou Replicar com vídeo fonte.");
          return;
        }
        const current = state.config.model as ImageModel | undefined;
        const index = Math.max(0, IMAGE_MODELS.indexOf(current ?? IMAGE_MODELS[0]));
        const next = IMAGE_MODELS[(index + 1) % IMAGE_MODELS.length];
        croqui.setCreateConfig({ model: next });
        ensureGlobalModelControl(croqui);
      }, true);
    }
    return;
  }

  const current = IMAGE_MODELS.includes(create.config.model as ImageModel)
    ? create.config.model as ImageModel
    : IMAGE_MODELS[0];
  label.textContent = imageModelLabel(current);
  button.title = "Clique para alternar o modelo de imagem conectado ao provider.";
  if (!button.dataset.v42ModelBound) {
    button.dataset.v42ModelBound = "1";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const state = croqui.getCreateState();
      if (state.mode !== "image") {
        croqui.showToast("Para vídeo, use Animar em uma imagem ou Replicar com vídeo fonte.");
        return;
      }
      const selected = IMAGE_MODELS.includes(state.config.model as ImageModel)
        ? state.config.model as ImageModel
        : IMAGE_MODELS[0];
      const index = IMAGE_MODELS.indexOf(selected);
      const next = IMAGE_MODELS[(index + 1) % IMAGE_MODELS.length];
      croqui.setCreateConfig({ model: next });
      ensureGlobalModelControl(croqui);
    }, true);
  }
}

function hideLegacyVideoModelUi(arrow: HTMLElement, kind: "image" | "video_animate" | "video_replicate") {
  const scope = arrow.closest(".nodeManualComposer,.nodeComposer,.manualComposer,.nodeSettings,.composer") ?? arrow.parentElement?.parentElement ?? document.body;
  const legacyLabels = new Set(["Kling", "Runway", "Fast"]);
  for (const button of scope.querySelectorAll<HTMLButtonElement>("button")) {
    const label = button.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (legacyLabels.has(label)) {
      button.style.display = "none";
      button.setAttribute("aria-hidden", "true");
      button.tabIndex = -1;
    }
  }
  if (kind === "video_animate") {
    for (const popup of scope.querySelectorAll<HTMLElement>(".modelPopup,.modelMenu,.settingsPopup,.nodeSettingsPopup")) {
      const text = popup.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (text.includes("Runway") || (text.includes("Kling") && text.includes("Fast"))) popup.style.display = "none";
    }
  }
}

function ensureNodeModelControl(croqui: CroquiApi, state: CroquiRuntimeState, activeNodeId: string, arrow: HTMLElement) {
  const baseNode = state.board.nodes.find((node) => node.id === activeNodeId);
  let select = document.querySelector("[data-v42-model-select]") as HTMLSelectElement | null;
  if (!baseNode || !["image", "video_animate", "video_replicate"].includes(baseNode.kind)) {
    select?.remove();
    return;
  }

  if (!select) {
    arrow.insertAdjacentHTML("beforebegin", '<select data-v42-model-select="1" class="nodeSettingsBtn" style="max-width:280px;margin-right:8px"></select>');
    select = document.querySelector("[data-v42-model-select]") as HTMLSelectElement | null;
    if (!select) return;
    select.addEventListener("change", () => {
      const nodeId = croqui.getActiveManualNodeId();
      if (!nodeId || !select) return;
      croqui.setManualConfig(nodeId, { model: select.value });
      window.dispatchEvent(new CustomEvent("majustudio:v42-config-change", { detail: { nodeId } }));
    });
  }

  hideLegacyVideoModelUi(arrow, baseNode.kind as "image" | "video_animate" | "video_replicate");
  const config = croqui.getManualConfig(activeNodeId) ?? {};
  const choices: Array<{ value: string; label: string }> = baseNode.kind === "image"
    ? IMAGE_MODELS.map((model) => ({ value: model, label: imageModelLabel(model) }))
    : baseNode.kind === "video_animate"
      ? IMAGE_ANIMATION_MODELS.map((model) => ({ value: model, label: imageAnimationModelLabel(model) }))
      : [{ value: "kling-3.0-motion-control", label: "Kling 3.0 · Motion Control" }];

  const signature = choices.map((choice) => choice.value).join("|");
  if (select.dataset.v42Options !== signature) {
    select.replaceChildren(...choices.map((choice) => {
      const option = document.createElement("option");
      option.value = choice.value;
      option.textContent = choice.label;
      return option;
    }));
    select.dataset.v42Options = signature;
  }

  const fallback = choices[0]?.value ?? "";
  const configured = typeof config.model === "string" && choices.some((choice) => choice.value === config.model)
    ? config.model
    : fallback;
  if (select.value !== configured) select.value = configured;
  select.disabled = choices.length === 1;
  select.title = choices.length === 1 ? "Modelo fixo deste node." : "Modelo real enviado ao provider.";
}

function paintCreditEstimates(croqui: CroquiApi, state: CroquiRuntimeState) {
  ensureGlobalModelControl(croqui);
  const create = croqui.getCreateState();
  const globalCredit = document.querySelector<HTMLElement>(".settingsFooter .creditText");
  if (globalCredit) {
    if (create.mode === "image") {
      const count = v42GenerationCount(create.config);
      globalCredit.innerHTML = creditSentence(estimateV42ImageCredits(create.config), count, 0);
      globalCredit.title = "Estimativa pelo mesmo cálculo usado no backend. O provider registra o custo real após concluir.";
    } else {
      globalCredit.textContent = "Vídeo precisa de fonte; o custo aparece no node após conectar a mídia.";
      globalCredit.title = "Motion usa a duração do vídeo fonte. Animar usa modelo, resolução e duração configurados.";
    }
  }

  const activeNodeId = croqui.getActiveManualNodeId();
  const arrow = document.querySelector<HTMLElement>(".nodeGenerateArrow");
  let nodeCredit = document.querySelector<HTMLElement>("[data-v42-real-credit]");
  if (!activeNodeId || !arrow) {
    nodeCredit?.remove();
    document.querySelector("[data-v42-model-select]")?.remove();
    return;
  }
  ensureNodeModelControl(croqui, state, activeNodeId, arrow);
  if (!nodeCredit) {
    nodeCredit = document.createElement("div");
    nodeCredit.dataset.v42RealCredit = "1";
    nodeCredit.style.fontSize = "11px";
    nodeCredit.style.lineHeight = "1.25";
    nodeCredit.style.opacity = ".78";
    nodeCredit.style.marginRight = "10px";
    nodeCredit.style.maxWidth = "260px";
    arrow.insertAdjacentElement("beforebegin", nodeCredit);
  }

  const baseNode = state.board.nodes.find((node) => node.id === activeNodeId);
  const config = croqui.getManualConfig(activeNodeId) ?? {};
  if (!baseNode) {
    nodeCredit.textContent = "Créditos —";
    return;
  }

  const refs = connectedReferenceCount(state, activeNodeId);
  const count = v42GenerationCount(config);
  let credits: number | null = null;
  if (baseNode.kind === "image") credits = estimateV42ImageCredits(config);
  else if (baseNode.kind === "video_animate") credits = estimateV42AnimationCredits(config);
  else if (baseNode.kind === "video_replicate") credits = estimateV42MotionCredits(config, motionSourceDuration(state, activeNodeId));

  if (credits == null) {
    nodeCredit.textContent = baseNode.kind === "video_replicate"
      ? "Créditos: conecte um vídeo com duração conhecida"
      : "Créditos —";
    nodeCredit.title = "O Motion Control depende da duração do vídeo fonte.";
    return;
  }
  nodeCredit.innerHTML = creditSentence(credits, count, refs);
  nodeCredit.title = refs > 0
    ? "As referências/DNA fazem parte do pedido. Não há taxa local separada por referência; o provider registra o custo real após concluir."
    : "Estimativa pelo mesmo cálculo usado no backend. O provider registra o custo real após concluir.";
}

function hydratePersistedGenerationConfigs(croqui: CroquiApi, state: CroquiRuntimeState) {
  for (const node of state.board.nodes) {
    if (node.kind === "image" && node.imageGenerationConfig) {
      croqui.setManualConfig(node.id, node.imageGenerationConfig as unknown as Record<string, unknown>);
    } else if (node.kind === "video_animate" && node.imageAnimationConfig) {
      croqui.setManualConfig(node.id, node.imageAnimationConfig as unknown as Record<string, unknown>);
    } else if (node.kind === "video_replicate" && node.videoGenerationConfig) {
      croqui.setManualConfig(node.id, node.videoGenerationConfig as unknown as Record<string, unknown>);
    }
  }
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
    hydratePersistedGenerationConfigs(api, state);
    renderRealResources(api, buildCroquiResourceCatalog(state.resources));
    window.requestAnimationFrame(() => paintCreditEstimates(api, state));
  };
  refresh();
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
    event.stopImmediatePropagation();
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
