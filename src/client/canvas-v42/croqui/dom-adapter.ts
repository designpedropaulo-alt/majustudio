import type { V42BoardSnapshot, V42NodeSnapshot, V42Result } from "../canvas-v42-adapter";
import type { LibrarySourceType } from "../../../shared/library";

export type CroquiResourceCategory = "imagens" | "videos" | "dna" | "referencias" | "resultados" | "uploads";

export type CroquiAsset = {
  id: string;
  name: string;
  type: "image" | "video" | "upload" | "dna";
  mediaKind?: "image" | "video";
  cat: CroquiResourceCategory;
  cats: CroquiResourceCategory[];
  origin: string;
  cls: string;
  url?: string;
  assetId?: string;
  source?: "library" | "result" | "dna";
  sourceType?: LibrarySourceType;
  createdAt?: string;
  favorite?: boolean;
  referenceOrigins?: string[];
};

export type CroquiApi = {
  clearCanvas(): void;
  setAssets(assets: CroquiAsset[]): void;
  getSelectedAsset(): CroquiAsset | null;
  createRuntimeNode(def: Record<string, unknown>, x: number, y: number, id: string): HTMLElement;
  createRuntimeEdge(sourceId: string, targetId: string, id: string): void;
  getEdges(): Array<{ id: string; source: string; target: string }>;
  getCreateState(): { mode: "image" | "video"; prompt: string; config: Record<string, unknown> };
  setCreateConfig(patch: Record<string, unknown>): void;
  getManualConfig(nodeId: string): Record<string, unknown> | null;
  setManualConfig(nodeId: string, patch: Record<string, unknown>): void;
  getActiveManualNodeId(): string | null;
  getSelectedNodeIds(): string[];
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
    origin: result ? "Recurso conectado" : node.kind === "dna" ? "DNA fixo" : "Canvas",
    prompt: node.prompt,
    refs: node.refs,
    refCount: node.refs.length,
    generated: Boolean(result && (node.kind === "image" || node.kind === "video" || node.kind === "dna")),
    assetId: result?.assetId,
    url: result?.assetUrl,
    mediaKind: result?.mediaKind,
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

function resultFromElement(element: HTMLElement): V42Result | null {
  const assetId = element.dataset.assetId;
  const assetUrl = element.dataset.assetUrl;
  if (!assetId || !assetUrl) return null;
  const mediaKind = element.dataset.mediaKind === "video" ? "video" : "image";
  return {
    id: element.dataset.resourceId || `resource_${assetId}`,
    assetId,
    assetUrl,
    mediaKind,
    status: "ready",
  };
}

export function readCroquiSnapshot(api: CroquiApi, base: V42BoardSnapshot): V42BoardSnapshot {
  const nodes = [...document.querySelectorAll<HTMLElement>("#canvas .node")].flatMap<V42NodeSnapshot>((element) => {
    const kind = element.dataset.type as V42NodeSnapshot["kind"] | undefined;
    if (!kind || !["image", "video", "upload", "dna", "prompt", "multiref"].includes(kind)) return [];
    const existing = base.nodes.find((node) => node.id === element.id);
    const prompt = kind === "prompt"
      ? element.querySelector<HTMLTextAreaElement>(".promptNodeTextarea")?.value ?? element.dataset.promptText ?? ""
      : api.getManualConfig(element.id)?.prompt?.toString() ?? existing?.prompt ?? "";
    const domResult = resultFromElement(element);
    const results = existing?.results?.length ? existing.results : domResult ? [domResult] : [];
    return [{
      id: element.id,
      kind,
      x: Number.parseFloat(element.style.left) || existing?.x || 0,
      y: Number.parseFloat(element.style.top) || existing?.y || 0,
      title: element.querySelector<HTMLElement>(".nodeTitle")?.textContent?.trim() || existing?.title || "",
      prompt,
      refs: existing?.refs ?? [],
      results,
      activeResultIndex: existing?.results?.length ? existing.activeResultIndex : 0,
      progress: existing?.progress,
      stage: existing?.stage,
    }];
  });
  return { viewport: base.viewport, nodes, edges: api.getEdges() };
}
