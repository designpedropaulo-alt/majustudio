import { useEffect, useMemo, useRef, useState } from "react";
import type { DnaProfile } from "../../shared/dna";
import type { LibraryAsset } from "../../shared/library";
import type { V42BoardSnapshot, V42Kind, V42Ref, V42Result } from "./canvas-v42-adapter";
import type { V42ResourceAction } from "./canvas-v42-resources";
import { downloadV42Media } from "./canvas-v42-resources";
import type { V42UploadedAsset } from "./canvas-v42-upload";
import "./canvas-v42.css";

type NodeKind = V42Kind;
type Variant = V42Result & { tone: number };
type CanvasNode = {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  title: string;
  prompt: string;
  refs: V42Ref[];
  variants: Variant[];
  activeVariant: number;
  status: "empty" | "loading" | "ready";
  progress?: number;
  stage?: string;
};
type Edge = { id: string; source: string; target: string };
type Point = { x: number; y: number };
type DragState = { id: string; start: Point; origins: Record<string, Point> };
type PaletteDrag = { kind: NodeKind; pointer: Point } | null;
type View = { x: number; y: number; zoom: number };
type NodeComposer = { nodeId: string; prompt: string; quantity: 1 | 2 | 3 | 4 } | null;
type GenerationStatus = { status: string; progress?: number; stage: string; completed?: number; total?: number };
type ImageGenerationRequest = {
  sourceNodeId: string;
  quantity: 1 | 2 | 3 | 4;
  snapshot: V42BoardSnapshot;
  onStatus: (status: GenerationStatus) => void;
};
type UploadTarget = { nodeId: string; mode: "upload" | "references" } | null;
type ResourceBundle = { assets: LibraryAsset[]; dna: DnaProfile | null };

type Props = {
  initialSnapshot?: V42BoardSnapshot | null;
  onSnapshotChange?: (snapshot: V42BoardSnapshot) => void;
  onGenerateImage?: (request: ImageGenerationRequest) => Promise<V42BoardSnapshot>;
  onUploadFiles?: (files: File[]) => Promise<V42UploadedAsset[]>;
  resources?: ResourceBundle;
  onFavoriteAsset?: (assetId: string, favorite: boolean) => Promise<void>;
  onResultAction?: (result: V42Result, action: V42ResourceAction) => Promise<V42BoardSnapshot>;
  persistenceLabel?: string;
};

const NODE_W = 142;
const NODE_H = 236;
const PROMPT_W = 250;
const PROMPT_H = 240;

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
function kindLabel(kind: NodeKind) {
  if (kind === "image") return "Imagem";
  if (kind === "video") return "Vídeo";
  if (kind === "upload") return "Upload";
  if (kind === "dna") return "DNA Maju";
  if (kind === "prompt") return "Texto / Prompt";
  return "Múltiplas refs";
}
function mapSnapshotNode(node: V42BoardSnapshot["nodes"][number]): CanvasNode {
  return {
    id: node.id, kind: node.kind, x: node.x, y: node.y, title: node.title, prompt: node.prompt,
    refs: node.refs,
    variants: node.results.map((result, resultIndex) => ({ ...result, tone: (resultIndex % 6) + 1 })),
    activeVariant: Math.min(Math.max(0, node.activeResultIndex), Math.max(0, node.results.length - 1)),
    status: node.results.length ? "ready" : (node.progress ?? 0) > 0 && (node.progress ?? 0) < 100 ? "loading" : node.kind === "dna" ? "ready" : "empty",
    progress: node.progress, stage: node.stage,
  };
}
function nodeSize(node: CanvasNode) {
  if (node.kind === "prompt") return { width: PROMPT_W, height: PROMPT_H };
  if (node.kind === "multiref" && node.refs.length > 0) {
    const count = node.refs.length + 1;
    const cols = count <= 4 ? 2 : count <= 9 ? 3 : 4;
    const rows = Math.ceil(count / cols);
    return { width: cols === 2 ? 300 : cols === 3 ? 390 : 500, height: 52 + rows * 108 + Math.max(0, rows - 1) * 10 + 16 };
  }
  return { width: NODE_W, height: NODE_H };
}
function intersects(a: DOMRect, b: DOMRect) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}
function assetMediaKind(asset: LibraryAsset): "image" | "video" { return asset.kind === "video" ? "video" : "image"; }

export function CanvasV42Page({
  initialSnapshot = null,
  onSnapshotChange,
  onGenerateImage,
  onUploadFiles,
  resources = { assets: [], dna: null },
  onFavoriteAsset,
  onResultAction,
  persistenceLabel = "Preview seguro",
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const initial = useRef(initialSnapshot);
  const [nodes, setNodes] = useState<CanvasNode[]>(() => initial.current?.nodes.map(mapSnapshotNode) ?? []);
  const [edges, setEdges] = useState<Edge[]>(() => initial.current?.edges ?? []);
  const [view, setView] = useState<View>(() => initial.current?.viewport ?? { x: 0, y: 0, zoom: 1 });
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteTab, setPaletteTab] = useState<"create" | "library" | "results">("create");
  const [mode, setMode] = useState<"image" | "video">("image");
  const [prompt, setPrompt] = useState("");
  const [drag, setDrag] = useState<DragState | null>(null);
  const [connection, setConnection] = useState<null | { source: string; pointer: Point; magnetTarget?: string }>(null);
  const [paletteDrag, setPaletteDrag] = useState<PaletteDrag>(null);
  const [marquee, setMarquee] = useState<null | { start: Point; current: Point; additive: boolean }>(null);
  const [viewerNodeId, setViewerNodeId] = useState<string | null>(null);
  const [nodeComposer, setNodeComposer] = useState<NodeComposer>(null);
  const [uploadTarget, setUploadTarget] = useState<UploadTarget>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [openMediaMenu, setOpenMediaMenu] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(resources.assets.filter((asset) => asset.favorite).map((asset) => asset.id)));

  useEffect(() => {
    setFavoriteIds(new Set(resources.assets.filter((asset) => asset.favorite).map((asset) => asset.id)));
  }, [resources.assets]);

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const viewerNode = viewerNodeId ? nodeMap.get(viewerNodeId) ?? null : null;
  const libraryAssets = useMemo(() => resources.assets.filter((asset) => asset.sourceType !== "generated" && asset.kind !== "identity"), [resources.assets]);
  const resultAssets = useMemo(() => resources.assets.filter((asset) => asset.sourceType === "generated" || asset.kind === "generated_image"), [resources.assets]);

  function snapshotFrom(nextNodes = nodes, nextEdges = edges, nextView = view): V42BoardSnapshot {
    return {
      viewport: nextView,
      nodes: nextNodes.map((node) => ({
        id: node.id, kind: node.kind, x: node.x, y: node.y, title: node.title, prompt: node.prompt,
        refs: node.refs,
        results: node.variants.map(({ tone: _tone, ...result }) => result),
        activeResultIndex: node.activeVariant,
        progress: node.progress, stage: node.stage,
      })),
      edges: nextEdges,
    };
  }
  function applySnapshot(snapshot: V42BoardSnapshot) {
    setNodes(snapshot.nodes.map(mapSnapshotNode)); setEdges(snapshot.edges); setView(snapshot.viewport);
  }
  useEffect(() => {
    if (!onSnapshotChange) return;
    const timer = window.setTimeout(() => onSnapshotChange(snapshotFrom()), 180);
    return () => window.clearTimeout(timer);
  }, [edges, nodes, onSnapshotChange, view]);

  function viewportPoint(clientX: number, clientY: number) {
    const rect = viewportRef.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  }
  function worldPoint(clientX: number, clientY: number) {
    const p = viewportPoint(clientX, clientY);
    return { x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom };
  }
  function createNode(kind: NodeKind, point?: Point, initialPrompt = "") {
    const viewport = viewportRef.current?.getBoundingClientRect();
    const fallback = {
      x: Math.max(24, (((viewport?.width ?? 900) / view.zoom) - NODE_W) / 2 - view.x / view.zoom - 160 + nodes.length * 18),
      y: 110 + (nodes.length % 4) * 22,
    };
    const base = point ?? fallback;
    const node: CanvasNode = { id: uid(kind), kind, x: base.x, y: base.y, title: kindLabel(kind), prompt: initialPrompt, refs: [], variants: [], activeVariant: 0, status: kind === "dna" ? "ready" : "empty" };
    setNodes((current) => [...current, node]);
    setSelected(new Set([node.id])); setPaletteOpen(false); return node;
  }
  function createAssetNode(asset: LibraryAsset) {
    const node = createNode("upload");
    const mediaKind = assetMediaKind(asset);
    setNodes((current) => current.map((item) => item.id === node.id ? {
      ...item, status: "ready", progress: 100, stage: "Biblioteca", activeVariant: 0,
      variants: [{ id: `asset_${asset.id}`, assetId: asset.id, assetUrl: asset.url, mediaKind, tone: 1 }],
    } : item));
  }
  function beginDrag(event: React.PointerEvent, node: CanvasNode) {
    if ((event.target as HTMLElement).closest("button,input,textarea,video")) return;
    event.stopPropagation();
    let nextSelected = selected;
    if (event.shiftKey) {
      nextSelected = new Set(selected); nextSelected.has(node.id) ? nextSelected.delete(node.id) : nextSelected.add(node.id); setSelected(nextSelected);
    } else if (!selected.has(node.id)) { nextSelected = new Set([node.id]); setSelected(nextSelected); }
    const ids = nextSelected.has(node.id) ? [...nextSelected] : [node.id];
    const origins: Record<string, Point> = {};
    nodes.forEach((item) => { if (ids.includes(item.id)) origins[item.id] = { x: item.x, y: item.y }; });
    setDrag({ id: node.id, start: { x: event.clientX, y: event.clientY }, origins });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function moveDrag(event: React.PointerEvent) {
    if (!drag) return;
    const dx = (event.clientX - drag.start.x) / view.zoom, dy = (event.clientY - drag.start.y) / view.zoom;
    setNodes((current) => current.map((node) => drag.origins[node.id] ? { ...node, x: drag.origins[node.id].x + dx, y: drag.origins[node.id].y + dy } : node));
  }
  function organize() {
    const maxWidth = Math.max(760, ((viewportRef.current?.clientWidth ?? 1100) - 80) / view.zoom);
    let x = 34, y = 34, rowH = 0;
    setNodes((current) => current.map((node) => {
      const size = nodeSize(node); if (x + size.width > maxWidth) { x = 34; y += rowH + 28; rowH = 0; }
      const next = { ...node, x, y }; x += size.width + 28; rowH = Math.max(rowH, size.height); return next;
    }));
  }
  function pickFiles(nodeId: string, mode: "upload" | "references") {
    if (uploadBusy) return; setUploadTarget({ nodeId, mode });
    window.setTimeout(() => { if (!uploadInputRef.current) return; uploadInputRef.current.value = ""; uploadInputRef.current.click(); }, 0);
  }
  async function handlePickedFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const target = uploadTarget; const selectedFiles = Array.from(event.target.files ?? []);
    if (!target || !selectedFiles.length) return;
    const files = target.mode === "references" ? selectedFiles.filter((file) => file.type.startsWith("image/")) : selectedFiles.slice(0, 1);
    if (!files.length) return;
    setUploadBusy(true);
    setNodes((current) => current.map((node) => node.id === target.nodeId ? { ...node, stage: "Enviando para R2…", ...(target.mode === "upload" ? { status: "loading" as const, progress: 12 } : {}) } : node));
    try {
      const assets = onUploadFiles ? await onUploadFiles(files) : files.map((file) => ({ id: uid("local"), assetId: uid("local_asset"), assetUrl: URL.createObjectURL(file), mediaKind: file.type.startsWith("video/") ? "video" as const : "image" as const, name: file.name }));
      setNodes((current) => current.map((node) => {
        if (node.id !== target.nodeId) return node;
        if (target.mode === "references") {
          const existing = new Set(node.refs.map((ref) => ref.assetId));
          const refs = assets.filter((asset) => asset.mediaKind === "image" && !existing.has(asset.assetId)).map((asset) => ({ id: `ref_${asset.assetId}`, assetId: asset.assetId, assetUrl: asset.assetUrl }));
          return { ...node, refs: [...node.refs, ...refs], stage: undefined };
        }
        const asset = assets[0];
        if (!asset) return { ...node, status: "empty", progress: undefined, stage: "Upload sem resultado" };
        return { ...node, status: "ready", progress: 100, stage: "Upload concluído", activeVariant: 0, variants: [{ id: `upload_${asset.assetId}`, assetId: asset.assetId, assetUrl: asset.assetUrl, mediaKind: asset.mediaKind, tone: 1 }] };
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha no upload";
      setNodes((current) => current.map((node) => node.id === target.nodeId ? { ...node, ...(target.mode === "upload" ? { status: "empty" as const, progress: undefined } : {}), stage: message } : node));
    } finally { setUploadBusy(false); setUploadTarget(null); event.target.value = ""; }
  }
  function startConnection(event: React.PointerEvent, nodeId: string) {
    event.stopPropagation(); setConnection({ source: nodeId, pointer: worldPoint(event.clientX, event.clientY) }); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function magneticTarget(clientX: number, clientY: number, source: string) {
    const candidates = [...document.querySelectorAll<HTMLElement>(".v42Node")].filter((el) => el.dataset.nodeId !== source);
    let best: { id: string; d: number } | null = null;
    for (const el of candidates) {
      const port = el.querySelector<HTMLElement>(".v42Port.in"); if (!port) continue;
      const r = port.getBoundingClientRect(); const d = Math.hypot(clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2));
      if (d < 74 && (!best || d < best.d)) best = { id: el.dataset.nodeId!, d };
    }
    return best?.id;
  }
  function updateConnection(event: React.PointerEvent) {
    if (!connection) return; const target = magneticTarget(event.clientX, event.clientY, connection.source);
    if (target) { const node = nodeMap.get(target); if (node) { setConnection({ ...connection, pointer: anchor(node, "left"), magnetTarget: target }); return; } }
    setConnection({ ...connection, pointer: worldPoint(event.clientX, event.clientY), magnetTarget: undefined });
  }
  function finishConnection(event: React.PointerEvent) {
    if (!connection) return;
    const direct = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
    const target = connection.magnetTarget ?? direct;
    if (target && target !== connection.source) setEdges((current) => current.some((edge) => edge.source === connection.source && edge.target === target) ? current : [...current, { id: uid("edge"), source: connection.source, target }]);
    setConnection(null);
  }
  function anchor(node: CanvasNode, side: "left" | "right") {
    const size = nodeSize(node); return { x: side === "right" ? node.x + size.width : node.x, y: node.y + size.height / 2 };
  }
  async function runNode(nodeId: string, quantity: 1 | 2 | 3 | 4, promptOverride?: string, seedNode?: CanvasNode) {
    const baseNodes = nodes.some((node) => node.id === nodeId) ? nodes : seedNode ? [...nodes, seedNode] : nodes;
    const generationNodes = baseNodes.map((node) => node.id === nodeId ? { ...node, prompt: promptOverride ?? node.prompt, status: "loading" as const, progress: 1, stage: "Preparando" } : node);
    const target = generationNodes.find((node) => node.id === nodeId); setNodes(generationNodes); setNodeComposer(null);
    if (target?.kind === "image" && onGenerateImage) {
      try {
        const result = await onGenerateImage({ sourceNodeId: nodeId, quantity, snapshot: snapshotFrom(generationNodes), onStatus: (status) => setNodes((current) => current.map((node) => node.id === nodeId ? { ...node, status: status.status === "succeeded" && status.completed === status.total ? "ready" : "loading", progress: status.progress ?? node.progress ?? 1, stage: status.stage } : node)) });
        applySnapshot(result);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Falha na geração"; setNodes((current) => current.map((node) => node.id === nodeId ? { ...node, status: "empty", progress: undefined, stage: message } : node));
      }
      return;
    }
    let progress = 1;
    const timer = window.setInterval(() => {
      progress = Math.min(100, progress + Math.max(5, Math.round(Math.random() * 17)));
      setNodes((current) => current.map((node) => node.id === nodeId ? { ...node, progress, stage: progress < 100 ? "Gerando" : "Concluído" } : node));
      if (progress >= 100) { window.clearInterval(timer); const variants = Array.from({ length: quantity }, (_, index) => ({ id: uid("variant"), tone: (index % 6) + 1 })); setNodes((current) => current.map((node) => node.id === nodeId ? { ...node, status: "ready", progress: 100, variants, activeVariant: 0 } : node)); }
    }, 90);
  }
  function submitComposer() {
    if (!prompt.trim()) return; const created = createNode(mode, undefined, prompt); const submittedPrompt = prompt; setPrompt(""); window.setTimeout(() => { void runNode(created.id, 1, submittedPrompt, created); }, 40);
  }
  function openNodeComposer(node: CanvasNode) { if (node.kind === "image" || node.kind === "video") setNodeComposer({ nodeId: node.id, prompt: node.prompt, quantity: 1 }); }
  function startPaletteDrag(event: React.PointerEvent, kind: NodeKind) { event.preventDefault(); event.stopPropagation(); setPaletteDrag({ kind, pointer: viewportPoint(event.clientX, event.clientY) }); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }
  function movePaletteDrag(event: React.PointerEvent) { if (paletteDrag) setPaletteDrag({ ...paletteDrag, pointer: viewportPoint(event.clientX, event.clientY) }); }
  function endPaletteDrag(event: React.PointerEvent) { if (!paletteDrag) return; const world = worldPoint(event.clientX, event.clientY); createNode(paletteDrag.kind, { x: world.x - NODE_W / 2, y: world.y - 24 }); setPaletteDrag(null); }
  function beginMarquee(event: React.PointerEvent) { if (event.target !== event.currentTarget) return; const p = viewportPoint(event.clientX, event.clientY); if (!event.shiftKey) setSelected(new Set()); setMarquee({ start: p, current: p, additive: event.shiftKey }); }
  function moveMarquee(event: React.PointerEvent) {
    if (!marquee || !viewportRef.current) return; const p = viewportPoint(event.clientX, event.clientY);
    const left = Math.min(marquee.start.x, p.x), top = Math.min(marquee.start.y, p.y), right = Math.max(marquee.start.x, p.x), bottom = Math.max(marquee.start.y, p.y);
    const viewport = viewportRef.current.getBoundingClientRect(); const box = new DOMRect(viewport.left + left, viewport.top + top, right - left, bottom - top);
    const hits = [...document.querySelectorAll<HTMLElement>(".v42Node")].filter((el) => intersects(box, el.getBoundingClientRect())).map((el) => el.dataset.nodeId!).filter(Boolean);
    setSelected((current) => new Set([...(marquee.additive ? current : []), ...hits])); setMarquee({ ...marquee, current: p });
  }
  function onWheel(event: React.WheelEvent) {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) {
      const rect = viewportRef.current?.getBoundingClientRect(); const px = event.clientX - (rect?.left ?? 0), py = event.clientY - (rect?.top ?? 0);
      const nextZoom = Math.max(.35, Math.min(2.2, view.zoom * Math.exp(-event.deltaY * .004))); const worldX = (px - view.x) / view.zoom, worldY = (py - view.y) / view.zoom;
      setView({ x: px - worldX * nextZoom, y: py - worldY * nextZoom, zoom: nextZoom });
    } else setView((current) => ({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY }));
  }
  async function toggleFavorite(active?: Variant) {
    if (!active?.assetId || !onFavoriteAsset) return;
    const next = !favoriteIds.has(active.assetId); const updated = new Set(favoriteIds); next ? updated.add(active.assetId) : updated.delete(active.assetId); setFavoriteIds(updated);
    try { await onFavoriteAsset(active.assetId, next); } catch { setFavoriteIds(favoriteIds); }
  }
  async function resultAction(active: Variant | undefined, action: V42ResourceAction) {
    if (!active || !onResultAction) return;
    const next = await onResultAction(active, action); applySnapshot(next); setOpenMediaMenu(null);
  }
  const marqueeStyle = marquee ? { left: Math.min(marquee.start.x, marquee.current.x), top: Math.min(marquee.start.y, marquee.current.y), width: Math.abs(marquee.current.x - marquee.start.x), height: Math.abs(marquee.current.y - marquee.start.y) } : undefined;
  const dnaFallback = resources.dna ? [resources.dna.authorities.face_close[0], resources.dna.authorities.expression_angle[0], resources.dna.authorities.full_body[0], resources.dna.authorities.back[0]].filter(Boolean) : [];

  return <div className="v42Page">
    <header className="v42Topbar"><button className="v42Brand" type="button">MAJUSTUDIO</button><div className="v42Project">Canvas v42 isolado</div><div className="v42TopRight"><span>{persistenceLabel}</span><span>{Math.round(view.zoom * 100)}%</span></div></header>
    <main ref={viewportRef} className="v42Viewport" onWheel={onWheel}
      onPointerMove={(event) => { moveDrag(event); updateConnection(event); movePaletteDrag(event); moveMarquee(event); }}
      onPointerUp={(event) => { setDrag(null); finishConnection(event); endPaletteDrag(event); setMarquee(null); }} onPointerDown={beginMarquee}>
      <div className="v42World" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        <svg className="v42Edges" aria-hidden="true">{edges.map((edge) => { const source = nodeMap.get(edge.source), target = nodeMap.get(edge.target); if (!source || !target) return null; const a = anchor(source, "right"), b = anchor(target, "left"), dx = Math.max(60, Math.abs(b.x - a.x) * .5); return <path key={edge.id} d={`M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`} />; })}{connection && (() => { const source = nodeMap.get(connection.source); if (!source) return null; const a = anchor(source, "right"), b = connection.pointer, dx = Math.max(60, Math.abs(b.x - a.x) * .5); return <path className="draft" d={`M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`} />; })()}</svg>
        {nodes.map((node) => {
          const ready = node.status === "ready" && node.variants.length > 0; const active = node.variants[node.activeVariant];
          return <article key={node.id} data-node-id={node.id} className={`v42Node v42Node-${node.kind} ${selected.has(node.id) ? "selected" : ""} ${connection?.magnetTarget === node.id ? "magnet" : ""}`} style={{ left: node.x, top: node.y, ...nodeSize(node) }} onPointerDown={(event) => beginDrag(event, node)} onDoubleClick={() => node.kind === "multiref" && node.refs.length > 0 && setViewerNodeId(node.id)}>
            <button className="v42Port in" type="button" aria-label="Entrada">＋</button><button className="v42Port out" type="button" aria-label="Saída" onPointerDown={(event) => startConnection(event, node.id)}>＋</button>
            {node.kind === "prompt" ? <textarea className="v42PromptNodeInput" value={node.prompt} placeholder="Digite o prompt aqui..." onChange={(event) => setNodes((current) => current.map((item) => item.id === node.id ? { ...item, prompt: event.target.value } : item))} />
            : node.kind === "multiref" ? node.refs.length === 0 ? <button className="v42EmptyMedia" type="button" onClick={() => pickFiles(node.id, "references")}><span className="v42EmptyIcon">↑</span><strong>Múltiplas refs</strong><small>Clique para adicionar imagens</small></button>
              : <div className="v42RefGroup"><div className="v42RefGroupHead"><strong>Múltiplas refs</strong><span>{node.refs.length}</span></div><div className="v42RefGrid">{node.refs.map((ref, index) => ref.assetUrl ? <img key={ref.id} className="v42Ref" src={ref.assetUrl} alt="" /> : <div key={ref.id} className={`v42Ref ref${(index % 6) + 1}`} />)}<button className="v42RefAdd" type="button" onClick={() => pickFiles(node.id, "references")}>＋<span>Adicionar</span></button></div></div>
            : node.kind === "dna" ? <div className="v42DnaCard">{resources.dna?.identityBoard ? <img src={resources.dna.identityBoard.url} alt="Identity Board da MAJU" /> : dnaFallback.length ? <div className="v42DnaGrid">{dnaFallback.map((asset) => <img key={asset.id} src={asset.url} alt={asset.name} />)}</div> : <div className="v42DnaEmpty">DNA Maju</div>}<span>DNA canônico</span></div>
            : ready ? <div className={`v42ReadyMedia tone${active?.tone ?? 1}`} style={active?.assetUrl && active.mediaKind !== "video" ? { backgroundImage: `url(${active.assetUrl})` } : undefined}>
                {active?.assetUrl && active.mediaKind === "video" && <video src={active.assetUrl} controls playsInline style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }} />}
                <div className="v42MediaToolbar"><button type="button" onClick={() => { void toggleFavorite(active); }}>{active?.assetId && favoriteIds.has(active.assetId) ? "♥" : "♡"}</button><button type="button" onClick={() => { void resultAction(active, "reference"); }}>↻</button><button type="button" onClick={() => setOpenMediaMenu((current) => current === node.id ? null : node.id)}>•••</button></div>
                {openMediaMenu === node.id && <div className="v42MediaMenu"><button type="button" onClick={() => { if (node.prompt) setPrompt(node.prompt); setOpenMediaMenu(null); }}>Reutilizar comando</button>{active?.mediaKind !== "video" && <><button type="button" onClick={() => { void resultAction(active, "reference"); }}>Usar como referência</button><button type="button" onClick={() => { void resultAction(active, "variation"); }}>Criar variação</button><button type="button" onClick={() => { void resultAction(active, "animate"); }}>Animar</button></>}<button type="button" onClick={() => active?.assetUrl && downloadV42Media(active.assetUrl, active.id, active.mediaKind ?? "image")}>Baixar</button></div>}
                {node.variants.length > 1 && <button className="v42VariantBadge" type="button">x{node.variants.length}</button>}
                {node.variants.length > 1 && <div className="v42VariantPanel">{node.variants.map((variant, index) => <button key={variant.id} className={`tone${variant.tone} ${index === node.activeVariant ? "active" : ""}`} style={variant.assetUrl ? { backgroundImage: `url(${variant.assetUrl})` } : undefined} type="button" onClick={() => setNodes((current) => current.map((item) => item.id === node.id ? { ...item, activeVariant: index } : item))} />)}</div>}
              </div>
            : node.status === "loading" ? <div className="v42LoadingMedia"><span>{node.progress ?? 1}%</span></div>
            : <button className={`v42EmptyMedia kind-${node.kind}`} type="button" onClick={() => node.kind === "upload" ? pickFiles(node.id, "upload") : openNodeComposer(node)}><span className="v42EmptyIcon">{node.kind === "video" ? "▶" : node.kind === "image" ? "▧" : "↑"}</span><strong>{kindLabel(node.kind)}</strong><small>{node.kind === "upload" ? "Suba um arquivo" : "Clique para configurar"}</small></button>}
          </article>;
        })}
      </div>
      {marquee && <div className="v42Marquee" style={marqueeStyle} />}<button className="v42Organize" type="button" onClick={organize}>Organizar</button>
      {paletteOpen && !paletteDrag && <section className="v42Palette" onPointerDown={(event) => event.stopPropagation()}>
        <div className="v42PaletteTabs"><button className={paletteTab === "create" ? "active" : ""} type="button" onClick={() => setPaletteTab("create")}>Criar</button><button className={paletteTab === "library" ? "active" : ""} type="button" onClick={() => setPaletteTab("library")}>Biblioteca</button><button className={paletteTab === "results" ? "active" : ""} type="button" onClick={() => setPaletteTab("results")}>Resultados</button></div>
        {paletteTab === "create" ? <div className="v42PaletteCreate">{(["upload", "image", "video", "prompt", "multiref", "dna"] as NodeKind[]).map((kind) => <button key={kind} type="button" onClick={() => createNode(kind)} onPointerDown={(event) => startPaletteDrag(event, kind)}><span>{kind === "video" ? "▶" : kind === "dna" ? "◎" : kind === "prompt" ? "✎" : kind === "multiref" ? "▦" : kind === "image" ? "▧" : "↑"}</span><strong>{kindLabel(kind)}</strong></button>)}</div>
        : <div className="v42ResourceGrid">{(paletteTab === "library" ? libraryAssets : resultAssets).map((asset) => <button key={asset.id} type="button" onClick={() => createAssetNode(asset)}>{asset.mimeType.startsWith("image/") ? <img src={asset.url} alt={asset.name} /> : <span className="v42ResourceVideo">▶</span>}<small>{asset.name}</small></button>)}{(paletteTab === "library" ? libraryAssets : resultAssets).length === 0 && <div className="v42ResourceEmpty">Nenhuma mídia disponível</div>}</div>}
      </section>}
      {paletteDrag && <div className="v42PaletteGhost" style={{ left: paletteDrag.pointer.x, top: paletteDrag.pointer.y }}>{kindLabel(paletteDrag.kind)}</div>}
      <input ref={uploadInputRef} type="file" hidden accept={uploadTarget?.mode === "references" ? "image/*" : "image/*,video/*"} multiple={uploadTarget?.mode === "references"} onChange={(event) => { void handlePickedFiles(event); }} />
      <section className={`v42Composer ${nodeComposer ? "nodeMode" : ""}`} onPointerDown={(event) => event.stopPropagation()}><textarea value={nodeComposer ? nodeComposer.prompt : prompt} onChange={(event) => nodeComposer ? setNodeComposer({ ...nodeComposer, prompt: event.target.value }) : setPrompt(event.target.value)} placeholder={nodeComposer ? `Descreva o ${nodeMap.get(nodeComposer.nodeId)?.kind === "video" ? "vídeo" : "resultado"}...` : "O que você quer criar?"} /><div className="v42ComposerFooter"><div className="v42ComposerLeft">{!nodeComposer && <button className="v42Circle" type="button" onClick={() => setPaletteOpen((current) => !current)}>＋</button>}{nodeComposer ? <button className="v42NodeComposerBack" type="button" onClick={() => setNodeComposer(null)}>← Node</button> : <div className="v42ModeSwitch"><button className={mode === "image" ? "active" : ""} type="button" onClick={() => setMode("image")}>Imagem</button><button className={mode === "video" ? "active" : ""} type="button" onClick={() => setMode("video")}>Vídeo</button></div>}</div><div className="v42ComposerRight">{nodeComposer ? <div className="v42Quantity">{([1,2,3,4] as const).map((quantity) => <button key={quantity} className={nodeComposer.quantity === quantity ? "active" : ""} type="button" onClick={() => setNodeComposer({ ...nodeComposer, quantity })}>x{quantity}</button>)}</div> : <button className="v42Summary" type="button">{mode === "image" ? "Imagem · 4:5 · 2K · x1" : "Vídeo · 9:16 · 720p · 8s · x1"}</button>}<button className="v42Send" type="button" disabled={!(nodeComposer ? nodeComposer.prompt.trim() : prompt.trim())} onClick={() => nodeComposer ? void runNode(nodeComposer.nodeId, nodeComposer.quantity, nodeComposer.prompt) : submitComposer()}>→</button></div></div></section>
    </main>
    {viewerNode && <div className="v42ViewerOverlay" onPointerDown={(event) => event.target === event.currentTarget && setViewerNodeId(null)}><section className="v42Viewer"><div className="v42ViewerHead"><strong>Múltiplas referências</strong><button type="button" onClick={() => setViewerNodeId(null)}>×</button></div><div className="v42ViewerGrid">{viewerNode.refs.map((ref, index) => ref.assetUrl ? <img key={ref.id} className="v42Ref" src={ref.assetUrl} alt="" /> : <div key={ref.id} className={`v42Ref ref${(index % 6) + 1}`} />)}</div></section></div>}
  </div>;
}
