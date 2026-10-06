import { readCroquiSnapshot, type CroquiApi } from "./dom-adapter";
import type { CroquiRuntimeState, V42CroquiRuntimeBridge } from "./runtime-bridge";

export function bindRuntimePersistence(input: {
  croqui: CroquiApi;
  runtime: V42CroquiRuntimeBridge;
  getState: () => CroquiRuntimeState;
  setState: (state: CroquiRuntimeState) => void;
  scheduleCreditPaint: () => void;
}) {
  const { croqui, runtime, getState, setState, scheduleCreditPaint } = input;

  window.addEventListener("majustudio:v42-config-change", async (event) => {
    const nodeId = (event as CustomEvent<{ nodeId?: string }>).detail?.nodeId;
    if (!nodeId) return;
    try {
      const next = await runtime.saveNodeGenerationConfig(nodeId, croqui.getManualConfig(nodeId) ?? {});
      setState(next);
      scheduleCreditPaint();
    } catch (error) {
      console.error("v42 config persistence", error);
      croqui.showToast("Não foi possível salvar a configuração do modelo");
    }
  });

  let timer = 0;
  const scheduleSave = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      try {
        const next = await runtime.saveSnapshot(readCroquiSnapshot(croqui, getState().snapshot));
        setState(next);
      } catch (error) {
        console.error("v42 autosave", error);
        croqui.showToast("Falha ao salvar");
      }
    }, 450);
  };

  document.addEventListener("pointerup", scheduleSave, true);
  document.addEventListener("input", (event) => {
    if ((event.target as Element | null)?.closest?.(".promptNode")) scheduleSave();
  }, true);
}
