import type { CroquiApi, CroquiAsset } from "./dom-adapter";
import type { CroquiRuntimeState } from "./runtime-bridge";

function setResourcePanelAvailability(hasAssets: boolean) {
  const visual = document.getElementById("previewVisual");
  if (visual) visual.style.display = hasAssets ? "" : "none";
  for (const id of ["openCanvas", "addPrompt"]) {
    const button = document.getElementById(id) as HTMLButtonElement | null;
    if (button) button.disabled = !hasAssets;
  }
}

export function clearResourcePanel(message = "Carregando recursos reais…") {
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

export function renderRealResources(croqui: CroquiApi, assets: CroquiAsset[]) {
  document.getElementById("assetList")?.replaceChildren();
  setResourcePanelAvailability(assets.length > 0);
  croqui.setAssets(assets);
  if (!assets.length) clearResourcePanel("Nenhum recurso real disponível");
  else setResourcePanelAvailability(true);
}

export function withCanonicalDnaMedia(state: CroquiRuntimeState) {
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
