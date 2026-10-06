import type { V42BoardSnapshot, V42Result } from "../canvas-v42-adapter";
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_MODELS,
  IMAGE_QUALITIES,
  IMAGE_RESOLUTIONS,
  type ImageModel,
} from "../../../shared/image-generation-config";
import {
  IMAGE_ANIMATION_ASPECT_RATIOS,
  IMAGE_ANIMATION_MODELS,
  defaultAnimationResolution,
  imageAnimationModelLabel,
  maxAnimationDuration,
  supportedAnimationResolutions,
  type ImageAnimationModel,
} from "../../../shared/image-animation-config";
import { MOTION_CHARACTER_ORIENTATIONS, MOTION_VIDEO_RESOLUTIONS } from "../../../shared/video-generation-config";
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

function installResponsiveRuntimeStyles() {
  if (document.getElementById("v42-responsive-runtime-style")) return;
  const style = document.createElement("style");
  style.id = "v42-responsive-runtime-style";
  style.textContent = `
    :root{
      --v42-studio-bg:#111214;
      --v42-studio-surface:#17181b;
      --v42-studio-surface-2:#1d1e21;
      --v42-studio-line:#2a2c30;
      --v42-studio-text:#f3f3f0;
      --v42-studio-muted:#a6a7aa;
      --v42-studio-soft:#74767b;
      --v42-studio-chip:#24262a;
      --v42-studio-button:#f1f1ee;
      --v42-studio-button-text:#131416;
    }
    *{box-sizing:border-box}
    .node,.asset,.assetCard,.promptBox,.nodeComposerBox{min-width:0!important}
    .node *,.asset *,.assetCard *,.promptBox *,.nodeComposerBox *{min-width:0}
    .node strong,.node span,.node p,.asset strong,.asset span,.asset p,.assetCard strong,.assetCard span,.assetCard p{
      overflow-wrap:anywhere;word-break:break-word
    }
    .nodeHead,.nodeTitle,.assetMeta,.assetTitle,.project,.promptRight,.nodeComposerRight{min-width:0}
    .nodeTitle,.assetTitle,.project strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    textarea,input,button{max-width:100%;font:inherit}
    #createSettings,#imageSettings,#videoSettings,#imageModelSelect,#videoModelSelect,
    #nodeSettingsPopover,#nodeImageSettings,#nodeVideoSettings{display:none!important;pointer-events:none!important}
    #overlay{z-index:2147482000!important}
    #selector{position:relative!important;z-index:2147482001!important}
    .node[data-type="prompt"]{height:auto!important;min-height:150px!important}
    .node[data-type="prompt"] .nodePreview{height:auto!important;min-height:104px!important}
    .promptNodeTextarea{min-height:104px!important;max-height:280px!important;resize:vertical!important}
    [data-v42-real-settings]{
      position:fixed;z-index:2147483000;width:min(430px,calc(100vw - 24px));
      max-height:min(620px,calc(100vh - 24px));overflow:auto;
      background:var(--v42-studio-surface);border:1px solid var(--v42-studio-line);border-radius:20px;
      box-shadow:0 28px 90px rgba(0,0,0,.58);padding:16px;color:var(--v42-studio-text);
      font-family:"Space Grotesk",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
    }
    [data-v42-real-settings] .v42SettingsHead{
      display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px
    }
    [data-v42-real-settings] .v42SettingsTitle{font-size:15px;font-weight:700;letter-spacing:-.02em;line-height:1.3;overflow-wrap:anywhere}
    [data-v42-real-settings] .v42SettingsClose{
      flex:0 0 auto;width:32px;height:32px;border-radius:999px;border:1px solid var(--v42-studio-line);
      background:var(--v42-studio-surface-2);color:var(--v42-studio-text);font-size:18px;cursor:pointer
    }
    [data-v42-real-settings] .v42SettingsGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    [data-v42-real-settings] .v42Field{display:flex;flex-direction:column;gap:7px;min-width:0;position:relative}
    [data-v42-real-settings] .v42Field.full{grid-column:1/-1}
    [data-v42-real-settings] .v42Field label{font-size:11px;color:var(--v42-studio-muted);font-weight:600;letter-spacing:.01em}
    [data-v42-real-settings] input,
    [data-v42-real-settings] .v42SelectButton{
      width:100%;min-width:0;min-height:42px;border-radius:12px;border:1px solid var(--v42-studio-line);
      background:var(--v42-studio-surface-2);color:var(--v42-studio-text);padding:0 12px;
      outline:none;text-align:left;display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer
    }
    [data-v42-real-settings] .v42SelectText{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    [data-v42-real-settings] .v42SelectChevron{flex:0 0 auto;color:var(--v42-studio-soft);font-size:12px}
    [data-v42-real-settings] input:focus,[data-v42-real-settings] .v42SelectButton:focus-visible{
      border-color:#55585f;box-shadow:0 0 0 3px rgba(255,255,255,.06)
    }
    [data-v42-real-settings] .v42SettingsHint{
      grid-column:1/-1;font-size:11px;line-height:1.5;color:var(--v42-studio-soft);overflow-wrap:anywhere
    }
    [data-v42-choice-menu]{
      position:fixed;z-index:2147483640;max-height:min(280px,calc(100vh - 24px));overflow:auto;
      padding:6px;background:var(--v42-studio-surface);border:1px solid var(--v42-studio-line);border-radius:14px;
      box-shadow:0 22px 70px rgba(0,0,0,.62);font-family:"Space Grotesk",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif
    }
    [data-v42-choice-menu] button{
      width:100%;border:0;border-radius:10px;background:transparent;color:var(--v42-studio-text);
      padding:10px 11px;text-align:left;cursor:pointer;display:flex;align-items:center;justify-content:space-between;
      gap:12px;white-space:normal;overflow-wrap:anywhere
    }
    [data-v42-choice-menu] button:hover,[data-v42-choice-menu] button[aria-selected="true"]{background:var(--v42-studio-chip)}
    [data-v42-choice-menu] .v42ChoiceCheck{color:var(--v42-studio-muted);flex:0 0 auto}
    [data-v42-model-select]{display:none!important}
    @media (max-width:760px){
      [data-v42-real-settings]{left:12px!important;right:12px!important;top:auto!important;bottom:12px!important;width:auto!important;max-height:72vh}
      [data-v42-real-settings] .v42SettingsGrid{grid-template-columns:1fr}
      [data-v42-real-settings] .v42Field.full{grid-column:auto}
      .promptBox,.nodeComposerBox{width:min(100%,calc(100vw - 20px))!important;max-width:none!important}
      .promptBottom,.nodeComposerBottom{gap:8px;flex-wrap:wrap}
      .promptLeft,.promptRight,.nodeComposerLeft,.nodeComposerRight{max-width:100%;flex-wrap:wrap}
      .modeBtn,.nodeSettingsBtn{max-width:100%!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    }
    @media (max-width:520px){
      .node{max-width:calc(100vw - 24px)!important}
      .asset,.assetCard{max-width:100%!important}
      .topbar,.toolbar{max-width:100vw;overflow-x:auto}
    }
  `;
  document.head.appendChild(style);
}

function suppressLegacySettingsUi() {
  [
    "createSettings","imageSettings","videoSettings","imageModelSelect","videoModelSelect",
    "nodeSettingsPopover","nodeImageSettings","nodeVideoSettings"
  ].forEach((id) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.setAttribute("aria-hidden", "true");
    (element as HTMLElement).style.display = "none";
  });
}

function closeChoiceMenu() {
  document.querySelector("[data-v42-choice-menu]")?.remove();
}

function ensureGlobalModelControl(croqui: CroquiApi) {
  const button = document.querySelector<HTMLButtonElement>(".createSettings .modelSelectBtn");
  if (!button) return;
  const create = croqui.getCreateState();
  const label = button.querySelector<HTMLElement>("span") ?? button;
  if (create.mode !== "image") {
    label.textContent = "Vídeo · use Animar ou Replicar";
    button.title = "A geração de vídeo precisa de uma imagem/vídeo fonte no Canvas.";
    return;
  }
  const current = IMAGE_MODELS.includes(create.config.model as ImageModel)
    ? create.config.model as ImageModel
    : IMAGE_MODELS[0];
  label.textContent = imageModelLabel(current);
  button.title = "Modelo real conectado ao provider.";
}

function syncConnectedSummary(croqui: CroquiApi) {
  const create = croqui.getCreateState();
  const summaryText = document.getElementById("summaryText");
  const summaryCount = document.getElementById("summaryCount");
  if (create.mode === "image") {
    const ratio = String(create.config.aspectRatio ?? create.config.imageRatio ?? "4:5");
    const resolution = String(create.config.resolution ?? create.config.imageRes ?? "2K");
    if (summaryText) summaryText.textContent = `Imagem · ${ratio} · ${resolution}`;
    if (summaryCount) summaryCount.textContent = `x${v42GenerationCount(create.config)}`;
  } else {
    if (summaryText) summaryText.textContent = "Vídeo · use Animar ou Replicar";
    if (summaryCount) summaryCount.textContent = "";
  }
}

function closeRealSettings() {
  closeChoiceMenu();
  document.querySelector("[data-v42-real-settings]")?.remove();
}

function selectField(
  label: string,
  values: Array<{ value: string; label: string }>,
  current: string,
  onChange: (value: string) => void,
  full = false,
) {
  const field = document.createElement("div");
  field.className = `v42Field${full ? " full" : ""}`;
  const caption = document.createElement("label");
  caption.textContent = label;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "v42SelectButton";
  button.setAttribute("aria-haspopup", "listbox");
  const text = document.createElement("span");
  text.className = "v42SelectText";
  const selected = values.find((item) => item.value === current) ?? values[0];
  text.textContent = selected?.label ?? "Selecionar";
  const chevron = document.createElement("span");
  chevron.className = "v42SelectChevron";
  chevron.textContent = "⌄";
  button.appendChild(text);
  button.appendChild(chevron);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeChoiceMenu();
    const rect = button.getBoundingClientRect();
    const menu = document.createElement("div");
    menu.dataset.v42ChoiceMenu = "1";
    menu.setAttribute("role", "listbox");
    const width = Math.max(180, Math.min(rect.width, window.innerWidth - 24));
    menu.style.width = `${width}px`;
    menu.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, rect.left))}px`;
    document.body.appendChild(menu);
    for (const item of values) {
      const option = document.createElement("button");
      option.type = "button";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", item.value === current ? "true" : "false");
      const optionText = document.createElement("span");
      optionText.textContent = item.label;
      const check = document.createElement("span");
      check.className = "v42ChoiceCheck";
      check.textContent = item.value === current ? "✓" : "";
      option.appendChild(optionText);
      option.appendChild(check);
      option.addEventListener("click", (optionEvent) => {
        optionEvent.preventDefault();
        optionEvent.stopPropagation();
        text.textContent = item.label;
        closeChoiceMenu();
        onChange(item.value);
      });
      menu.appendChild(option);
    }
    const menuHeight = Math.min(menu.scrollHeight, 280);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top = spaceBelow >= Math.min(menuHeight, 180)
      ? rect.bottom + 6
      : Math.max(12, rect.top - menuHeight - 6);
    menu.style.top = `${top}px`;
  });
  field.appendChild(caption);
  field.appendChild(button);
  return field;
}

function numberField(
  label: string,
  current: number,
  min: number,
  max: number,
  onChange: (value: number) => void,
) {
  const field = document.createElement("div");
  field.className = "v42Field";
  const caption = document.createElement("label");
  caption.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.step = "1";
  input.value = String(current);
  input.addEventListener("change", () => {
    const value = Math.max(min, Math.min(max, Math.round(Number(input.value) || current)));
    input.value = String(value);
    onChange(value);
  });
  field.appendChild(caption);
  field.appendChild(input);
  return field;
}

function positionRealSettings(panel: HTMLElement, trigger: HTMLElement) {
  if (window.innerWidth <= 760) return;
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(440, window.innerWidth - 24);
  panel.style.width = `${width}px`;
  panel.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width))}px`;
  panel.style.top = "12px";
  requestAnimationFrame(() => {
    const height = Math.min(panel.scrollHeight, window.innerHeight - 24);
    const above = rect.top - height - 8;
    const below = rect.bottom + 8;
    panel.style.top = `${above >= 12 ? above : Math.min(window.innerHeight - height - 12, below)}px`;
  });
}

function openRealSettings(
  croqui: CroquiApi,
  state: CroquiRuntimeState,
  trigger: HTMLElement,
  nodeId: string | null,
) {
  closeRealSettings();
  const node = nodeId ? state.board.nodes.find((item) => item.id === nodeId) : null;
  const create = croqui.getCreateState();
  if (!node && create.mode !== "image") {
    croqui.showToast("Para vídeo, use Animar ou Replicar.");
    return;
  }
  const kind = node?.kind ?? "image";
  if (!["image", "video_animate", "video_replicate"].includes(kind)) return;

  const panel = document.createElement("div");
  panel.dataset.v42RealSettings = "1";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  const head = document.createElement("div");
  head.className = "v42SettingsHead";
  const title = document.createElement("div");
  title.className = "v42SettingsTitle";
  title.textContent = kind === "image" ? "Configurações · Imagem"
    : kind === "video_animate" ? "Configurações · Animar"
      : "Configurações · Replicar movimento";
  const close = document.createElement("button");
  close.className = "v42SettingsClose";
  close.type = "button";
  close.textContent = "×";
  close.addEventListener("click", closeRealSettings);
  head.appendChild(title);
  head.appendChild(close);
  const grid = document.createElement("div");
  grid.className = "v42SettingsGrid";
  panel.appendChild(head);
  panel.appendChild(grid);

  const read = () => nodeId ? (croqui.getManualConfig(nodeId) ?? {}) : croqui.getCreateState().config;
  const write = (patch: Record<string, unknown>) => {
    if (nodeId) {
      croqui.setManualConfig(nodeId, patch);
      window.dispatchEvent(new CustomEvent("majustudio:v42-config-change", { detail: { nodeId } }));
    } else {
      croqui.setCreateConfig(patch);
      ensureGlobalModelControl(croqui);
      syncConnectedSummary(croqui);
    }
  };
  const rerender = () => openRealSettings(croqui, state, trigger, nodeId);

  if (kind === "image") {
    const cfg = read();
    const model = IMAGE_MODELS.includes(cfg.model as ImageModel) ? cfg.model as ImageModel : IMAGE_MODELS[0];
    [
      selectField("Modelo", IMAGE_MODELS.map((value) => ({ value, label: imageModelLabel(value) })), model, (value) => write({ model: value }), true),
      selectField("Qualidade", IMAGE_QUALITIES.map((value) => ({ value, label: value === "xhigh" ? "XHigh" : value === "max" ? "Max" : value.charAt(0).toUpperCase() + value.slice(1) })), String(cfg.quality ?? "medium"), (value) => write({ quality: value })),
      selectField("Resolução", IMAGE_RESOLUTIONS.map((value) => ({ value, label: value })), String(cfg.resolution ?? cfg.imageRes ?? "2K"), (value) => write({ resolution: value, imageRes: value })),
      selectField("Proporção", IMAGE_ASPECT_RATIOS.map((value) => ({ value, label: value })), String(cfg.aspectRatio ?? cfg.imageRatio ?? "4:5"), (value) => write({ aspectRatio: value, imageRatio: value })),
      selectField("Quantidade", [1,2,3,4].map((value) => ({ value: String(value), label: `x${value}` })), String(v42GenerationCount(cfg)), (value) => write({ count: Number(value), quantity: Number(value) })),
    ].forEach((field) => grid.appendChild(field));
  } else if (kind === "video_animate") {
    const cfg = read();
    const model = IMAGE_ANIMATION_MODELS.includes(cfg.model as ImageAnimationModel) ? cfg.model as ImageAnimationModel : IMAGE_ANIMATION_MODELS[0];
    const resolution = String(cfg.resolution ?? cfg.videoRes ?? defaultAnimationResolution(model));
    [
      selectField("Modelo", IMAGE_ANIMATION_MODELS.map((value) => ({ value, label: imageAnimationModelLabel(value) })), model, (value) => {
        const next = value as ImageAnimationModel;
        write({ model: next, resolution: defaultAnimationResolution(next), videoRes: defaultAnimationResolution(next) });
        rerender();
      }, true),
      selectField("Resolução", supportedAnimationResolutions(model).map((value) => ({ value, label: value })), resolution, (value) => write({ resolution: value, videoRes: value })),
      numberField("Duração (s)", Number(cfg.durationSeconds ?? 5), model.startsWith("seedance-") ? 4 : 3, maxAnimationDuration(model), (value) => write({ durationSeconds: value, videoDuration: value })),
      selectField("Movimento", ["subtle","natural","dynamic"].map((value) => ({ value, label: value === "subtle" ? "Suave" : value === "natural" ? "Natural" : "Dinâmico" })), String(cfg.movement ?? "natural"), (value) => write({ movement: value })),
      selectField("Proporção", IMAGE_ANIMATION_ASPECT_RATIOS.map((value) => ({ value, label: value })), String(cfg.aspectRatio ?? cfg.videoRatio ?? "auto"), (value) => write({ aspectRatio: value, videoRatio: value })),
      selectField("Quantidade", [1,2,3,4].map((value) => ({ value: String(value), label: `x${value}` })), String(v42GenerationCount(cfg)), (value) => write({ count: Number(value), quantity: Number(value) })),
    ].forEach((field) => grid.appendChild(field));
  } else {
    const cfg = read();
    const duration = nodeId ? motionSourceDuration(state, nodeId) : null;
    [
      selectField("Modelo", [{ value: "kling-3.0-motion-control", label: "Kling 3.0 · Motion Control" }], "kling-3.0-motion-control", () => {}, true),
      selectField("Resolução", MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value })), String(cfg.resolution ?? cfg.videoRes ?? "720p"), (value) => write({ resolution: value, videoRes: value })),
      selectField("Orientação do personagem", MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "image" ? "Seguir imagem" : "Seguir vídeo" })), String(cfg.characterOrientation ?? cfg.orientation ?? "image"), (value) => write({ characterOrientation: value, orientation: value })),
      selectField("Quantidade", [1,2,3,4].map((value) => ({ value: String(value), label: `x${value}` })), String(v42GenerationCount(cfg)), (value) => write({ count: Number(value), quantity: Number(value) })),
    ].forEach((field) => grid.appendChild(field));
    const hint = document.createElement("div");
    hint.className = "v42SettingsHint";
    hint.textContent = duration ? `Duração do vídeo-fonte: ${duration.toFixed(1)}s. O custo do Motion usa essa duração.` : "Conecte um vídeo-fonte para calcular duração e créditos do Motion.";
    grid.appendChild(hint);
  }

  const hint = document.createElement("div");
  hint.className = "v42SettingsHint";
  hint.textContent = "Somente configurações realmente conectadas ao provider são exibidas aqui.";
  grid.appendChild(hint);
  document.body.appendChild(panel);
  positionRealSettings(panel, trigger);
}

function bindRealSettingsControls(croqui: CroquiApi, getState: () => CroquiRuntimeState) {
  installResponsiveRuntimeStyles();
  suppressLegacySettingsUi();
  syncConnectedSummary(croqui);
  document.addEventListener("click", (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("button");
    if (!button || button.closest("[data-v42-real-settings]")) return;
    const label = button.textContent?.replace(/\s+/g, " ").trim() ?? "";
    const isNodeSettings = button.id === "nodeSettingsBtn" || (label === "Configurações" && Boolean(button.closest(".nodeComposer,.nodeComposerBox,.manualComposer")));
    const isGlobalSettings = button.id === "modeSummary" || (button.matches(".modeBtn") && Boolean(button.closest(".promptBox")));
    if (!isNodeSettings && !isGlobalSettings) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openRealSettings(croqui, getState(), button, isNodeSettings ? croqui.getActiveManualNodeId() : null);
  }, true);
  window.addEventListener("resize", () => closeRealSettings());
  document.addEventListener("pointerdown", (event) => {
    const panel = document.querySelector<HTMLElement>("[data-v42-real-settings]");
    if (!panel) {
      if (!(event.target as Element | null)?.closest?.("[data-v42-choice-menu],.v42SelectButton")) closeChoiceMenu();
      return;
    }
    const targetElement = event.target as Element | null;
    const target = event.target as Node | null;
    if (target && panel.contains(target)) return;
    if (targetElement?.closest?.("[data-v42-choice-menu],.v42SelectButton,.modeBtn,.nodeSettingsBtn")) return;
    closeRealSettings();
  }, true);
}

function paintCreditEstimates(croqui: CroquiApi, state: CroquiRuntimeState) {
  ensureGlobalModelControl(croqui);
  syncConnectedSummary(croqui);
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
    return;
  }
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
