import type { V42BoardSnapshot, V42NodeSnapshot, V42Result } from "../canvas-v42-adapter";

export type CroquiAsset = {
  id: string;
  name: string;
  type: "image" | "video" | "upload" | "dna";
  cat: "imagens" | "videos" | "dna" | "referencias" | "resultados" | "uploads";
  origin: string;
  cls: string;
  url?: string;
  assetId?: string;
};

export type CroquiApi = {
  clearCanvas(): void;
  setAssets(assets: CroquiAsset[]): void;
  createRuntimeNode(def: Record<string, unknown>, x: number, y: number, id: string): HTMLElement;
  createRuntimeEdge(sourceId: string, targetId: string, id: string): void;
  getEdges(): Array<{ id: string; source: string; target: string }>;
  getCreateState(): { mode: "image" | "video"; prompt: string; config: Record<string, unknown> };
  getManualConfig(nodeId: string): Record<string, unknown> | null;
  getActiveManualNodeId(): string | null;
  closeManualComposer(): void;
  showToast(message: string): void;
  setBusy(busy: boolean): void;
  resolveNode(nodeId: string, results: V42Result[]): void;
  decorateMedia(nodeId: string, result: V42Result | null): void;
};

declare global {
  interface Window { __V42_CROQUI_API__?: CroquiApi; }
}

export function nodeDef(node: V42NodeSnapshot) {
  const result = node.results[node.activeResultIndex] ?? node.results.at(-1) ?? null;
  return {
    type: node.kind,
    empty: node.kind === "prompt" || node.kind === "multiref" || (node.kind !== "dna" && !result),
    title: node.title,
    origin: result ? "Resultado gerado" : node.kind === "dna" ? "DNA fixo" : "Canvas",
    prompt: node.prompt,
    refs: node.refs,
    refCount: node.refs.length,
    generated: Boolean(result && (node.kind === "image" || node.kind === "video")),
  };
}

export function hydrateCroqui(api: CroquiApi, snapshot: V42BoardSnapshot) {
  api.clearCanvas();
  for (const item of snapshot.nodes) {
    api.createRuntimeNode(nodeDef(item), item.x, item.y, item.id);
    const active = item.results[item.activeResultIndex] ?? item.results.at(-1) ?? null;
    api.resolveNode(item.id, item.results);
    api.decorateMedia(item.id, active);
  }
  for (const edge of snapshot.edges) api.createRuntimeEdge(edge.source, edge.target, edge.id);
}

export function readCroquiSnapshot(api: CroquiApi, base: V42BoardSnapshot): V42BoardSnapshot {
  const nodes = [...document.querySelectorAll<HTMLElement>("#canvas .node")].flatMap<V42NodeSnapshot>((element) => {
    const kind = element.dataset.type as V42NodeSnapshot["kind"] | undefined;
    if (!kind || !["image", "video", "upload", "dna", "prompt", "multiref"].includes(kind)) return [];
    const existing = base.nodes.find((node) => node.id === element.id);
    const prompt = kind === "prompt"
      ? element.querySelector<HTMLTextAreaElement>(".promptNodeTextarea")?.value ?? element.dataset.promptText ?? ""
      : api.getManualConfig(element.id)?.prompt?.toString() ?? existing?.prompt ?? "";
    return [{
      id: element.id,
      kind,
      x: Number.parseFloat(element.style.left) || existing?.x || 0,
      y: Number.parseFloat(element.style.top) || existing?.y || 0,
      title: element.querySelector<HTMLElement>(".nodeTitle")?.textContent?.trim() || existing?.title || "",
      prompt,
      refs: existing?.refs ?? [],
      results: existing?.results ?? [],
      activeResultIndex: existing?.activeResultIndex ?? 0,
      progress: existing?.progress,
      stage: existing?.stage,
    }];
  });
  return { viewport: base.viewport, nodes, edges: api.getEdges() };
}
