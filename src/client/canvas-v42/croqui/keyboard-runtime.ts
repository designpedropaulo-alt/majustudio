import { readCroquiSnapshot, type CroquiApi } from "./dom-adapter";
import type { CroquiRuntimeState, V42CroquiRuntimeBridge } from "./runtime-bridge";
import { closeCanonicalSettings } from "./settings-runtime";

function isEditableTarget(target: EventTarget | null) {
  const element = target instanceof Element ? target : null;
  if (!element) return false;
  if (element.closest("input,textarea,select")) return true;
  const editable = element.closest<HTMLElement>("[contenteditable]");
  return Boolean(editable && editable.isContentEditable);
}

function closeTransientUi(croqui: CroquiApi) {
  closeCanonicalSettings();
  croqui.closeManualComposer();
  document.querySelectorAll<HTMLElement>(".node.menuOpen").forEach((node) => node.classList.remove("menuOpen"));
  document.querySelectorAll<HTMLElement>(".node.variantOpen,.node.variantsOpen").forEach((node) => {
    node.classList.remove("variantOpen", "variantsOpen");
  });
  const closeSelector = document.getElementById("closeSel") as HTMLButtonElement | null;
  closeSelector?.click();
}

export function bindCanvasKeyboardShortcuts(input: {
  croqui: CroquiApi;
  runtime: V42CroquiRuntimeBridge;
  getState: () => CroquiRuntimeState;
  setState: (state: CroquiRuntimeState) => void;
  refresh: () => void;
}) {
  const { croqui, runtime, getState, setState, refresh } = input;

  document.addEventListener("keydown", async (event) => {
    if (event.defaultPrevented) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeTransientUi(croqui);
      return;
    }

    if (event.key !== "Delete" && event.key !== "Backspace") return;
    if (isEditableTarget(event.target)) return;

    const selectedIds = [...new Set(croqui.getSelectedNodeIds())].filter(Boolean);
    if (!selectedIds.length) return;

    event.preventDefault();
    try {
      const selected = new Set(selectedIds);
      const current = readCroquiSnapshot(croqui, getState().snapshot);
      const snapshot = {
        ...current,
        nodes: current.nodes.filter((node) => !selected.has(node.id)),
        edges: current.edges.filter((edge) => !selected.has(edge.source) && !selected.has(edge.target)),
      };
      const next = await runtime.saveSnapshot(snapshot);
      setState(next);
      refresh();
      croqui.showToast(selectedIds.length === 1 ? "Item excluído" : `${selectedIds.length} itens excluídos`);
    } catch (error) {
      console.error("v42 keyboard delete", error);
      croqui.showToast("Não foi possível excluir");
    }
  });
}
