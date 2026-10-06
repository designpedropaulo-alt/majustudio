import { v42GenerationCount } from "../v42-generation-config";
import { hydrateCroqui, readCroquiSnapshot, type CroquiApi } from "./dom-adapter";
import type { CroquiRuntimeState, V42CroquiRuntimeBridge } from "./runtime-bridge";

export function bindGenerationRuntime(input: {
  croqui: CroquiApi;
  runtime: V42CroquiRuntimeBridge;
  getState: () => CroquiRuntimeState;
  setState: (state: CroquiRuntimeState) => void;
  refresh: () => void;
}) {
  const { croqui, runtime, getState, setState, refresh } = input;

  document.getElementById("send")?.addEventListener("click", async (event) => {
    event.preventDefault();

    const create = croqui.getCreateState();
    if (create.mode !== "image") {
      croqui.showToast("Vídeo precisa de uma fonte. Use Animar em uma imagem ou conecte imagem/vídeo ao node de vídeo.");
      return;
    }
    if (!create.prompt.trim()) {
      croqui.showToast("Escreva um prompt para gerar");
      return;
    }
    try {
      croqui.setBusy(true);
      let snapshot = readCroquiSnapshot(croqui, getState().snapshot);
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
      let next = await runtime.saveSnapshot(snapshot);
      setState(next);
      hydrateCroqui(croqui, next.snapshot);
      const quantity = v42GenerationCount(create.config);
      next = await runtime.generateImage({
        sourceNodeId: id,
        snapshot: next.snapshot,
        quantity,
        config: create.config,
      });
      setState(next);
      refresh();
      croqui.showToast("Geração concluída");
    } catch (error) {
      console.error("v42 generation", error);
      croqui.showToast("Falha na geração");
    } finally {
      croqui.setBusy(false);
    }
  }, true);

  document.querySelector(".nodeGenerateArrow")?.addEventListener("click", async (event) => {
    event.preventDefault();

    const nodeId = croqui.getActiveManualNodeId();
    if (!nodeId) return;
    const state = getState();
    const node = state.snapshot.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return;
    const config = croqui.getManualConfig(nodeId);
    if (node.kind === "image" && (!config || !String(config.prompt ?? "").trim())) {
      croqui.showToast("Escreva um prompt neste node");
      return;
    }
    if (node.kind !== "image" && node.kind !== "video") return;

    try {
      croqui.setBusy(true);
      const snapshot = readCroquiSnapshot(croqui, state.snapshot);
      if (node.kind === "video") {
        const next = await runtime.generateVideo({ sourceNodeId: nodeId, snapshot, config });
        setState(next);
        refresh();
        croqui.closeManualComposer();
        croqui.showToast(v42GenerationCount(config) > 1 ? `Vídeos concluídos · x${v42GenerationCount(config)}` : "Vídeo concluído");
        return;
      }

      let next = await runtime.saveSnapshot(snapshot);
      setState(next);
      const quantity = v42GenerationCount(config);
      next = await runtime.generateImage({
        sourceNodeId: nodeId,
        snapshot: next.snapshot,
        quantity,
        config: config ?? undefined,
      });
      setState(next);
      refresh();
      croqui.closeManualComposer();
      croqui.showToast(quantity > 1 ? `Gerado no mesmo node · x${quantity} variações` : "Gerado no mesmo node");
    } catch (error) {
      console.error("v42 node generation", error);
      croqui.showToast("Falha na geração");
    } finally {
      croqui.setBusy(false);
    }
  }, true);
}
