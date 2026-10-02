import type { V42BoardSnapshot } from "../canvas-v42-adapter";
import { V42CroquiRuntimeBridge } from "./runtime-bridge";
import { hydrateCroqui, readCroquiSnapshot, type CroquiApi, type CroquiAsset } from "./dom-adapter";

const params = new URLSearchParams(window.location.search);
const projectId = (params.get("projectId") ?? "").trim();
const api = window.__V42_CROQUI_API__ as CroquiApi | undefined;

function mapAssets(state: Awaited<ReturnType<V42CroquiRuntimeBridge["load"]>>): CroquiAsset[] {
  const mapped: CroquiAsset[] = state.resources.assets.map((asset) => {
    const type = asset.kind === "video" ? "video" : asset.sourceType === "upload" ? "upload" : "image";
    const cat = asset.sourceType === "generated"
      ? "resultados"
      : asset.sourceType === "upload"
        ? "uploads"
        : asset.kind === "video"
          ? "videos"
          : "imagens";
    return {
      id: asset.id,
      assetId: asset.id,
      name: asset.name,
      type,
      cat,
      origin: asset.sourceType === "generated" ? "Resultado gerado" : asset.sourceType === "upload" ? "Upload" : "Biblioteca",
      cls: asset.sourceType === "generated" ? "result" : asset.sourceType === "upload" ? "upload" : asset.kind === "video" ? "video" : "",
      url: asset.url,
    };
  });
  mapped.unshift({
    id: state.resources.dna.id,
    assetId: state.resources.dna.id,
    name: "DNA MAJU canônico",
    type: "dna",
    cat: "dna",
    origin: "Personagem",
    cls: "dna",
  });
  return mapped;
}

async function start() {
  if (!api || !projectId) return;
  const runtime = new V42CroquiRuntimeBridge(projectId);
  let state = await runtime.load();
  api.setAssets(mapAssets(state));
  hydrateCroqui(api, state.snapshot);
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

  document.getElementById("send")?.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const create = api.getCreateState();
    if (create.mode !== "image") {
      api.showToast("Vídeo por prompt ainda não está conectado");
      return;
    }
    if (!create.prompt.trim()) {
      api.showToast("Escreva um prompt para gerar");
      return;
    }
    try {
      api.setBusy(true);
      let snapshot: V42BoardSnapshot = readCroquiSnapshot(api, state.snapshot);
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
      hydrateCroqui(api, state.snapshot);
      api.setAssets(mapAssets(state));
      api.showToast("Geração concluída");
    } catch (error) {
      console.error("v42 generation", error);
      api.showToast("Falha na geração");
    } finally {
      api.setBusy(false);
    }
  }, true);

  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/*,video/*";
  picker.multiple = true;
  picker.hidden = true;
  document.body.appendChild(picker);
  document.getElementById("uploadBtn")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    picker.click();
  }, true);
  picker.addEventListener("change", async () => {
    const files = [...(picker.files ?? [])];
    picker.value = "";
    if (!files.length) return;
    try {
      const uploaded = await runtime.upload(files);
      state = runtime.state;
      api.setAssets(mapAssets(state));
      api.showToast(`${uploaded.length} arquivo(s) enviado(s)`);
    } catch (error) {
      console.error("v42 upload", error);
      api.showToast("Falha no upload");
    }
  });
}

void start();
