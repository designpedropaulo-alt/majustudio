import type { V42BoardSnapshot, V42Result } from "../canvas-v42-adapter";
import type { V42UploadedAsset } from "../canvas-v42-upload";
import { readCroquiSnapshot, type CroquiApi, type CroquiAsset } from "./dom-adapter";
import { addResourceToSnapshot, attachResourceToPrompt } from "./resource-actions";
import type { CroquiRuntimeState, V42CroquiRuntimeBridge } from "./runtime-bridge";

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

export function bindResourceInteractions(input: {
  croqui: CroquiApi;
  runtime: V42CroquiRuntimeBridge;
  getState: () => CroquiRuntimeState;
  setState: (state: CroquiRuntimeState) => void;
  refresh: () => void;
  scheduleCreditPaint: () => void;
}) {
  const { croqui, runtime, getState, setState, refresh, scheduleCreditPaint } = input;

  document.getElementById("openCanvas")?.addEventListener("click", async (event) => {
    event.preventDefault();
    const selected = croqui.getSelectedAsset();
    if (!selected) return croqui.showToast("Selecione um recurso");
    try {
      const current = readCroquiSnapshot(croqui, getState().snapshot);
      const prepared = addResourceToSnapshot(current, selected);
      const next = await runtime.saveSnapshot(prepared.snapshot);
      setState(next);
      refresh();
      document.getElementById("closeSel")?.click();
      croqui.showToast(selected.type === "dna" ? "DNA adicionado ao Canvas" : "Recurso adicionado ao Canvas");
    } catch (error) {
      console.error("v42 open resource", error);
      croqui.showToast("Não foi possível adicionar o recurso");
    }
  }, true);

  document.getElementById("addPrompt")?.addEventListener("click", async (event) => {
    event.preventDefault();
    const selected = croqui.getSelectedAsset();
    if (!selected) return croqui.showToast("Selecione um recurso");
    try {
      const current = readCroquiSnapshot(croqui, getState().snapshot);
      const prepared = attachResourceToPrompt(current, selected, croqui.getActiveManualNodeId());
      const next = await runtime.saveSnapshot(prepared.snapshot);
      setState(next);
      refresh();
      document.getElementById("closeSel")?.click();
      croqui.showToast(selected.type === "dna" ? "DNA conectado ao prompt" : "Referência conectada ao prompt");
    } catch (error) {
      console.error("v42 attach resource", error);
      croqui.showToast("Não foi possível conectar o recurso");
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
      let snapshot = readCroquiSnapshot(croqui, getState().snapshot);
      uploaded.forEach((asset, index) => {
        const prepared = addResourceToSnapshot(
          snapshot,
          uploadedAssetForCanvas(asset),
          { x: 120 + index * 34, y: 100 + index * 28 },
        );
        snapshot = prepared.snapshot;
      });
      setState(await runtime.saveSnapshot(snapshot));
      setState(await runtime.refreshResources());
      refresh();
      scheduleCreditPaint();
      document.getElementById("closeSel")?.click();
      croqui.showToast(`${uploaded.length} arquivo(s) adicionado(s) ao Canvas`);
    } catch (error) {
      console.error("v42 upload", error);
      croqui.showToast("Falha no upload");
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
          let snapshot = readCroquiSnapshot(croqui, getState().snapshot);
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
          setState(await runtime.saveSnapshot(snapshot));
          refresh();
          croqui.showToast("Referência removida");
        } catch (error) {
          console.error("v42 reference remove", error);
          croqui.showToast("Falha ao remover referência");
        }
        return;
      }
    }

    const snapshotNode = getState().snapshot.nodes.find((candidate) => candidate.id === node.id);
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
      let snapshot = readCroquiSnapshot(croqui, getState().snapshot);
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
      setState(await runtime.saveSnapshot(snapshot));
      setState(await runtime.refreshResources());
      refresh();
      croqui.showToast(target.mode === "refs" ? "Referências adicionadas" : "Upload adicionado ao node");
    } catch (error) {
      console.error("v42 node upload", error);
      croqui.showToast("Falha no upload");
    }
  });

  document.addEventListener("click", async (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("[data-menu],[data-tool]");
    if (!button) return;
    const action = button.dataset.menu ?? button.dataset.tool;
    if (!action || action === "menu") return;
    const node = button.closest<HTMLElement>(".node");
    if (!node) return;
    const result = activeResult(getState().snapshot, node.id);
    if (!result) return;
    event.preventDefault();
    try {
      if (action === "favorite") {
        if (result.assetId) setState(await runtime.favorite(result.assetId, true));
        croqui.showToast("Favoritado");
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
        croqui.showToast("Ação ainda não conectada");
        return;
      }
      setState(await runtime.actOnResult(result, mapped));
      refresh();
      croqui.showToast(mapped === "variation" ? "Variação preparada" : mapped === "reference" ? "Incluído no comando" : "Animação preparada");
    } catch (error) {
      console.error("v42 result action", error);
      croqui.showToast("Ação não concluída");
    }
  });
}
