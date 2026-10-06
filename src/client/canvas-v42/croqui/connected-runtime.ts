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
    *{box-sizing:border-box}
    .node,.asset,.assetCard,.promptBox,.nodeComposerBox{min-width:0!important}
    .node *,.asset *,.assetCard *,.promptBox *,.nodeComposerBox *{min-width:0}
    .node strong,.node span,.node p,.asset strong,.asset span,.asset p,.assetCard strong,.assetCard span,.assetCard p{
      overflow-wrap:anywhere;word-break:break-word
    }
    .nodeHead,.nodeTitle,.assetMeta,.assetTitle,.project,.promptRight,.nodeComposerRight{min-width:0}
    .nodeTitle,.assetTitle,.project strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    textarea,input,button{max-width:100%;font:inherit}
    #overlay{z-index:2147482000!important}
    #selector{z-index:2147482001!important}
    .v42CanonicalSettings{overflow:visible!important}
    .v42CanonicalSettings .modeSpecific{display:block!important}
    .v42CanonicalSettings .settingsSegment{min-width:0}
    .v42CanonicalSettings .settingsChoice{
      min-width:0;white-space:normal;overflow-wrap:anywhere;line-height:1.15;padding:7px 6px
    }
    .v42CanonicalSettings .modelSelectBtn span:first-child{
      min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left
    }
    .v42CanonicalSettings .v42AspectChoice{
      min-height:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px
    }
    .v42AspectGlyph{
      display:block;border:1.5px solid currentColor;border-radius:2px;opacity:.88;flex:0 0 auto
    }
    .v42CanonicalModelWrap{position:relative}
    .v42CanonicalModelMenu{
      position:fixed!important;z-index:2147483640!important;padding:4px;
      grid-template-columns:1fr!important;max-height:min(280px,calc(100vh - 24px));overflow:auto;
      border:1px solid rgba(255,255,255,.075);box-shadow:0 18px 50px rgba(0,0,0,.5);
      background:#242527;border-radius:13px
    }
    .v42CanonicalModelMenu .settingsChoice{text-align:left;min-height:36px}
    .node[data-type="prompt"]{height:auto!important;min-height:150px!important}
    .node[data-type="prompt"] .nodePreview{height:auto!important;min-height:104px!important}
    .promptNodeTextarea{min-height:104px!important;max-height:280px!important;resize:vertical!important}
    .createSettings.v42CanonicalSettings,
    #nodeSettingsPopover.v42CanonicalSettings{
      position:fixed!important;width:min(310px,calc(100vw - 24px))!important;
      max-height:min(620px,calc(100vh - 96px));overflow:auto!important;
      opacity:1!important;pointer-events:auto!important;transform:none!important;z-index:2147483000!important
    }
    @media (max-width:760px){
      .createSettings.v42CanonicalSettings{
        right:12px!important;left:12px!important;top:auto!important;bottom:78px!important;
        width:auto!important;max-height:68vh!important;overflow:auto!important
      }
      #nodeSettingsPopover.v42CanonicalSettings{
        left:12px!important;right:12px!important;bottom:12px!important;top:auto!important;
        width:auto!important;max-height:72vh
      }
      .v42CanonicalSettings .settingsSegment.cols4{grid-template-columns:repeat(2,minmax(0,1fr))}
      .promptBox,.nodeComposerBox{width:min(100%,calc(100vw - 20px))!important;max-width:none!important}
      .promptBottom,.nodeComposerBottom{gap:8px;flex-wrap:wrap}
      .promptLeft,.promptRight,.nodeComposerLeft,.nodeComposerRight{max-width:100%;flex-wrap:wrap}
      .modeBtn,.nodeSettingsBtn{max-width:100%!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    }
    @media (max-width:520px){
      .node{max-width:calc(100vw - 24px)!important}
      .asset,.assetCard{max-width:100%!important}
      .topbar,.toolbar{max-width:100vw;overflow-x:auto}
      .v42CanonicalSettings .settingsSegment.cols3,
      .v42CanonicalSettings .settingsSegment.cols4{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
  `;
  document.head.appendChild(style);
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

function closeCanonicalModelMenu() {
  document.querySelector("[data-v42-canonical-model-menu]")?.remove();
}

function viewportSafeTop() {
  const topbar = document.querySelector<HTMLElement>(".topbar");
  return Math.max(12, (topbar?.getBoundingClientRect().bottom ?? 0) + 12);
}

function positionCanonicalSettings(panel: HTMLElement, trigger: HTMLElement) {
  if (window.innerWidth <= 760) return;
  const safeTop = viewportSafeTop();
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(310, window.innerWidth - 24);
  panel.style.width = `${width}px`;
  panel.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width))}px`;
  panel.style.right = "auto";
  panel.style.bottom = "auto";
  requestAnimationFrame(() => {
    const available = Math.max(180, rect.top - safeTop - 8);
    panel.style.maxHeight = `${Math.min(620, available)}px`;
    const height = Math.min(panel.scrollHeight, Math.min(620, available));
    panel.style.top = `${Math.max(safeTop, rect.top - height - 8)}px`;
  });
}

function closeCanonicalSettings() {
  closeCanonicalModelMenu();
  const create = document.getElementById("createSettings");
  create?.classList.remove("open", "v42CanonicalSettings");
  if (create instanceof HTMLElement) {
    create.style.removeProperty("display");
    create.style.removeProperty("left");
    create.style.removeProperty("top");
    create.style.removeProperty("right");
    create.style.removeProperty("bottom");
    create.style.removeProperty("width");
    create.style.removeProperty("max-height");
  }
  const node = document.getElementById("nodeSettingsPopover");
  node?.classList.remove("open", "v42CanonicalSettings", "createSettings");
  if (node instanceof HTMLElement) {
    node.style.removeProperty("display");
    node.style.removeProperty("left");
    node.style.removeProperty("top");
    node.style.removeProperty("right");
    node.style.removeProperty("bottom");
  }
  document.getElementById("modeSummary")?.classList.remove("open");
}

function settingBlock(label: string, content: HTMLElement) {
  const block = document.createElement("div");
  block.className = "settingsBlock";
  const caption = document.createElement("div");
  caption.className = "settingsLabel";
  caption.textContent = label;
  block.appendChild(caption);
  block.appendChild(content);
  return block;
}

function segmentField(
  values: Array<{ value: string; label: string }>,
  current: string,
  onChange: (value: string) => void,
  columns = 3,
  aspect = false,
) {
  const segment = document.createElement("div");
  segment.className = `settingsSegment cols${Math.min(4, Math.max(2, columns))}`;
  for (const item of values) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `settingsChoice${item.value === current ? " active" : ""}${aspect ? " v42AspectChoice" : ""}`;
    if (aspect) {
      const glyph = document.createElement("span");
      glyph.className = "v42AspectGlyph";
      const parts = item.value.split(":").map(Number);
      const w = parts[0] || 1;
      const h = parts[1] || 1;
      const max = 22;
      const scale = max / Math.max(w, h);
      glyph.style.width = `${Math.max(8, Math.round(w * scale))}px`;
      glyph.style.height = `${Math.max(8, Math.round(h * scale))}px`;
      button.appendChild(glyph);
    }
    const text = document.createElement("span");
    text.textContent = item.label;
    button.appendChild(text);
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onChange(item.value);
    });
    segment.appendChild(button);
  }
  return segment;
}

function modelField(
  values: Array<{ value: string; label: string }>,
  current: string,
  onChange: (value: string) => void,
) {
  const wrap = document.createElement("div");
  wrap.className = "modelSelect v42CanonicalModelWrap";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "modelSelectBtn";
  const label = document.createElement("span");
  label.textContent = values.find((item) => item.value === current)?.label ?? values[0]?.label ?? "Modelo";
  const chevron = document.createElement("span");
  chevron.textContent = "⌄";
  button.appendChild(label);
  button.appendChild(chevron);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const old = wrap.querySelector(".v42CanonicalModelMenu");
    if (old) {
      old.remove();
      return;
    }
    closeCanonicalModelMenu();
    const menu = segmentField(values, current, (value) => {
      onChange(value);
      closeCanonicalModelMenu();
    }, 2);
    menu.classList.add("v42CanonicalModelMenu");
    menu.dataset.v42CanonicalModelMenu = "1";
    document.body.appendChild(menu);
    const rect = button.getBoundingClientRect();
    const width = Math.max(180, Math.min(rect.width, window.innerWidth - 24));
    menu.style.width = `${width}px`;
    menu.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, rect.left))}px`;
    requestAnimationFrame(() => {
      const menuHeight = Math.min(menu.scrollHeight, 280);
      const below = window.innerHeight - rect.bottom - 12;
      const top = below >= Math.min(160, menuHeight)
        ? rect.bottom + 6
        : Math.max(viewportSafeTop(), rect.top - menuHeight - 6);
      menu.style.top = `${top}px`;
    });
  });
  wrap.appendChild(button);
  return wrap;
}

function openCanonicalSettings(
  croqui: CroquiApi,
  state: CroquiRuntimeState,
  trigger: HTMLElement,
  nodeId: string | null,
) {
  closeCanonicalSettings();
  const node = nodeId ? state.board.nodes.find((item) => item.id === nodeId) : null;
  const create = croqui.getCreateState();
  if (!node && create.mode !== "image") {
    croqui.showToast("Para vídeo, use Animar ou Replicar.");
    return;
  }
  const kind = node?.kind ?? "image";
  if (!["image", "video_animate", "video_replicate"].includes(kind)) return;

  const panel = document.getElementById(nodeId ? "nodeSettingsPopover" : "createSettings");
  if (!(panel instanceof HTMLElement)) return;
  panel.replaceChildren();
  panel.classList.add("open", "v42CanonicalSettings");
  if (nodeId) {
    panel.classList.add("createSettings");
    panel.style.display = "block";
  } else {
    document.getElementById("modeSummary")?.classList.add("open");
  }
  positionCanonicalSettings(panel, trigger);

  const read = () => nodeId ? (croqui.getManualConfig(nodeId) ?? {}) : croqui.getCreateState().config;
  const write = (patch: Record<string, unknown>) => {
    if (nodeId) {
      croqui.setManualConfig(nodeId, patch);
      window.dispatchEvent(new CustomEvent("majustudio:v42-config-change", { detail: { nodeId } }));
    } else {
      croqui.setCreateConfig(patch);
      syncConnectedSummary(croqui);
    }
    openCanonicalSettings(croqui, state, trigger, nodeId);
  };

  const mode = document.createElement("div");
  mode.className = "settingsModeTabs";
  const modeButton = document.createElement("button");
  modeButton.type = "button";
  modeButton.className = "settingsChoice active";
  modeButton.textContent = kind === "image" ? "▧ Imagem" : kind === "video_animate" ? "▶ Animar" : "▶ Replicar";
  mode.appendChild(modeButton);
  panel.appendChild(mode);

  const body = document.createElement("div");
  body.className = "modeSpecific";
  panel.appendChild(body);

  const cfg = read();
  if (kind === "image") {
    const model = IMAGE_MODELS.includes(cfg.model as ImageModel) ? cfg.model as ImageModel : IMAGE_MODELS[0];
    body.appendChild(settingBlock("Modelo", modelField(
      IMAGE_MODELS.map((value) => ({ value, label: imageModelLabel(value) })),
      model,
      (value) => write({ model: value }),
    )));
    body.appendChild(settingBlock("Qualidade", segmentField(
      IMAGE_QUALITIES.map((value) => ({ value, label: value === "xhigh" ? "XHigh" : value === "max" ? "Max" : value.charAt(0).toUpperCase() + value.slice(1) })),
      String(cfg.quality ?? "medium"),
      (value) => write({ quality: value }),
      3,
    )));
    body.appendChild(settingBlock("Proporção", segmentField(
      IMAGE_ASPECT_RATIOS.map((value) => ({ value, label: value })),
      String(cfg.aspectRatio ?? cfg.imageRatio ?? "4:5"),
      (value) => write({ aspectRatio: value, imageRatio: value }),
      3,
      true,
    )));
    body.appendChild(settingBlock("Resolução", segmentField(
      IMAGE_RESOLUTIONS.map((value) => ({ value, label: value })),
      String(cfg.resolution ?? cfg.imageRes ?? "2K"),
      (value) => write({ resolution: value, imageRes: value }),
      3,
    )));
  } else if (kind === "video_animate") {
    const model = IMAGE_ANIMATION_MODELS.includes(cfg.model as ImageAnimationModel) ? cfg.model as ImageAnimationModel : IMAGE_ANIMATION_MODELS[0];
    body.appendChild(settingBlock("Modelo", modelField(
      IMAGE_ANIMATION_MODELS.map((value) => ({ value, label: imageAnimationModelLabel(value) })),
      model,
      (value) => {
        const next = value as ImageAnimationModel;
        write({ model: next, resolution: defaultAnimationResolution(next), videoRes: defaultAnimationResolution(next) });
      },
    )));
    body.appendChild(settingBlock("Resolução", segmentField(
      supportedAnimationResolutions(model).map((value) => ({ value, label: value })),
      String(cfg.resolution ?? cfg.videoRes ?? defaultAnimationResolution(model)),
      (value) => write({ resolution: value, videoRes: value }),
      2,
    )));
    body.appendChild(settingBlock("Duração", segmentField(
      Array.from({ length: Math.max(1, maxAnimationDuration(model) - (model.startsWith("seedance-") ? 4 : 3) + 1) }, (_, index) => {
        const value = index + (model.startsWith("seedance-") ? 4 : 3);
        return { value: String(value), label: `${value}s` };
      }),
      String(cfg.durationSeconds ?? 5),
      (value) => write({ durationSeconds: Number(value), videoDuration: Number(value) }),
      4,
    )));
    body.appendChild(settingBlock("Movimento", segmentField(
      [
        { value: "subtle", label: "Suave" },
        { value: "natural", label: "Natural" },
        { value: "dynamic", label: "Dinâmico" },
      ],
      String(cfg.movement ?? "natural"),
      (value) => write({ movement: value }),
      3,
    )));
    body.appendChild(settingBlock("Proporção", segmentField(
      IMAGE_ANIMATION_ASPECT_RATIOS.map((value) => ({ value, label: value })),
      String(cfg.aspectRatio ?? cfg.videoRatio ?? "auto"),
      (value) => write({ aspectRatio: value, videoRatio: value }),
      3,
      true,
    )));
  } else {
    body.appendChild(settingBlock("Modelo", modelField(
      [{ value: "kling-3.0-motion-control", label: "Kling 3.0 · Motion Control" }],
      "kling-3.0-motion-control",
      () => {},
    )));
    body.appendChild(settingBlock("Resolução", segmentField(
      MOTION_VIDEO_RESOLUTIONS.map((value) => ({ value, label: value })),
      String(cfg.resolution ?? cfg.videoRes ?? "720p"),
      (value) => write({ resolution: value, videoRes: value }),
      2,
    )));
    body.appendChild(settingBlock("Orientação", segmentField(
      MOTION_CHARACTER_ORIENTATIONS.map((value) => ({ value, label: value === "image" ? "Seguir imagem" : "Seguir vídeo" })),
      String(cfg.characterOrientation ?? cfg.orientation ?? "image"),
      (value) => write({ characterOrientation: value, orientation: value }),
      2,
    )));
  }

  body.appendChild(settingBlock("Variações", segmentField(
    [1, 2, 3, 4].map((value) => ({ value: String(value), label: `x${value}` })),
    String(v42GenerationCount(cfg)),
    (value) => write({ count: Number(value), quantity: Number(value) }),
    4,
  )));

  const footer = document.createElement("div");
  footer.className = "settingsFooter";
  const credit = document.createElement("div");
  credit.className = "creditText";
  const done = document.createElement("button");
  done.type = "button";
  done.className = "settingsDone";
  done.textContent = "Pronto";
  done.addEventListener("click", (event) => {
    event.preventDefault();
    closeCanonicalSettings();
  });
  footer.appendChild(credit);
  footer.appendChild(done);
  panel.appendChild(footer);
  paintCreditEstimates(croqui, state);
}

function bindRealSettingsControls(croqui: CroquiApi, getState: () => CroquiRuntimeState) {
  installResponsiveRuntimeStyles();
  syncConnectedSummary(croqui);
  document.addEventListener("click", (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("button");
    if (!button || button.closest(".v42CanonicalSettings")) return;
    const label = button.textContent?.replace(/\s+/g, " ").trim() ?? "";
    const isNodeSettings = button.id === "nodeSettingsBtn" || (label === "Configurações" && Boolean(button.closest(".nodeComposer,.nodeComposerBox,.manualComposer")));
    const isGlobalSettings = button.id === "modeSummary" || (button.matches(".modeBtn") && Boolean(button.closest(".promptBox")));
    if (!isNodeSettings && !isGlobalSettings) return;
    event.preventDefault();
    openCanonicalSettings(croqui, getState(), button, isNodeSettings ? croqui.getActiveManualNodeId() : null);
  });
  window.addEventListener("resize", () => closeCanonicalSettings());
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as Element | null;
    const panel = target?.closest?.(".v42CanonicalSettings");
    if (panel) return;
    if (target?.closest?.("[data-v42-canonical-model-menu]")) return;
    const trigger = target?.closest?.(".modeBtn,.nodeSettingsBtn");
    if (trigger) return;
    closeCanonicalSettings();
  }, true);
}

function paintCreditEstimates(croqui: CroquiApi, state: CroquiRuntimeState) {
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
