import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "../shared/projects";
import type { GenerationRun } from "../shared/generation";
import {
  EMPTY_CANVAS_BOARD,
  canConnectCanvasNodes,
  canvasRolesForTarget,
  defaultCanvasEdgeRole,
  parseCanvasBoard,
  type CanvasBoard,
  type CanvasEdge,
  type CanvasEdgeRole,
  type CanvasNode,
  type CanvasNodeKind,
} from "../shared/canvas";
import { CanvasBatchUploadControl } from "./CanvasBatchUploadControl";
import { CanvasDnaPreview } from "./CanvasDnaPreview";
import { CanvasUploadControl } from "./CanvasUploadControl";
import { StudioSelect } from "./StudioSelect";
import "./canvas.css";

type Theme = "light" | "dark";
type Props = { project: Project; theme: Theme; onTheme: () => void; onExit: () => void };
type DragState = { id: string; startX: number; startY: number; nodeX: number; nodeY: number } | null;
type PanState = { startX: number; startY: number; viewX: number; viewY: number } | null;
type ConnectionState = { sourceId: string; x: number; y: number } | null;
type EdgeMenuState = { edgeId: string; x: number; y: number } | null;
type VideoQuoteResponse = { quote?: { estimatedCredits: number; durationSeconds: number }; error?: string };
type NodeSize = { width: number; height: number };

const WORLD_W = 7000;
const WORLD_H = 5000;
const NODE_W = 286;
const TERMINAL_RUN_STATUSES = new Set<string>(["completed", "partial", "failed", "cancelled"]);
const NODE_LABEL: Record<CanvasNodeKind, string> = {
  text: "Texto", image: "Imagem", reference_batch: "Lote de Referências", upload: "Upload", dna: "DNA MAJU",
  video_replicate: "Vídeo — Replicar", video_animate: "Vídeo — Animar", result_image: "Resultado imagem",
  result_batch: "Resultado em Massa", result_video: "Resultado vídeo", note: "Nota",
};
const ROLE_LABEL: Record<CanvasEdgeRole, string> = {
  prompt: "Prompt", reference: "Principal", composition: "Composição", clothes: "Roupa", scene: "Cenário",
  face: "Rosto", body: "Corpo", identity: "Identidade", source: "Fonte", anchor: "Âncora", frame: "Frame",
  batch: "Lote", other: "Outra", result: "Resultado",
};
const PALETTE_KINDS: CanvasNodeKind[] = ["text", "image", "reference_batch", "video_replicate", "video_animate", "upload", "dna", "note"];

function isTerminalRunStatus(status?: string | null) {
  return !!status && TERMINAL_RUN_STATUSES.has(status);
}

function makeNode(kind: CanvasNodeKind, x: number, y: number): CanvasNode {
  const isVideo = kind === "video_replicate" || kind === "video_animate";
  return {
    id: crypto.randomUUID(), kind, x, y, title: NODE_LABEL[kind],
    text: "",
    composition: "free", clothes: "free", scene: "free", identity: "maju",
    referenceItems: kind === "reference_batch" ? [] : undefined,
    resultItems: kind === "result_batch" ? [] : undefined,
    videoEngine: isVideo ? "kling" : undefined,
    videoDurationSeconds: kind === "video_animate" ? 5 : undefined,
    estimatedCredits: isVideo ? null : undefined,
  };
}
function storageKey(projectId: string) { return `majustudio-canvas:${projectId}`; }
function loadBoard(projectId: string): CanvasBoard {
  try { return parseCanvasBoard(JSON.parse(localStorage.getItem(storageKey(projectId)) || "null")) ?? structuredClone(EMPTY_CANVAS_BOARD); }
  catch { return structuredClone(EMPTY_CANVAS_BOARD); }
}
function paletteDescription(kind: CanvasNodeKind) {
  if (kind === "reference_batch") return "Várias referências";
  if (kind === "video_replicate") return "Replicar movimento";
  if (kind === "video_animate") return "Animar uma imagem";
  if (kind === "image") return "Geração no ChatGPT";
  if (kind === "text") return "Prompt / direção";
  if (kind === "upload") return "Imagem ou vídeo";
  if (kind === "dna") return "Identidade oficial";
  return "Organização";
}

export function CanvasPage({ project, theme, onTheme, onExit }: Props) {
  const initial = useRef(loadBoard(project.id));
  const [nodes, setNodes] = useState<CanvasNode[]>(initial.current.nodes);
  const [edges, setEdges] = useState<CanvasEdge[]>(initial.current.edges);
  const [viewport, setViewport] = useState(initial.current.viewport);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  const [pan, setPan] = useState<PanState>(null);
  const [connecting, setConnecting] = useState<ConnectionState>(null);
  const [edgeMenu, setEdgeMenu] = useState<EdgeMenuState>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState("Carregando…");
  const [toast, setToast] = useState("");
  const [serverLoaded, setServerLoaded] = useState(false);
  const [nodeSizes, setNodeSizes] = useState<Record<string, NodeSize>>({});
  const canvasRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);
  const pollTimers = useRef<Set<number>>(new Set());
  const trackedRuns = useRef<Set<string>>(new Set());
  const requestedQuotes = useRef<Map<string, string>>(new Map());
  void theme;

  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2400); }, []);
  const updateNode = useCallback((id: string, patch: Partial<CanvasNode>) => setNodes((current) => current.map((node) => node.id === id ? { ...node, ...patch } : node)), []);
  const persistBoard = useCallback(async (board: CanvasBoard) => {
    localStorage.setItem(storageKey(project.id), JSON.stringify(board));
    const response = await fetch(`/api/projects/${project.id}/canvas`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ board }) });
    if (!response.ok) throw new Error("canvas_save_failed");
  }, [project.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/projects/${project.id}/canvas`);
        if (response.ok) {
          const payload = await response.json() as { board?: unknown };
          const board = parseCanvasBoard(payload.board);
          if (!cancelled && board) { setNodes(board.nodes); setEdges(board.edges); setViewport(board.viewport); localStorage.setItem(storageKey(project.id), JSON.stringify(board)); }
        }
      } finally { if (!cancelled) { setServerLoaded(true); setSaveLabel("Salvo automaticamente"); } }
    })();
    return () => { cancelled = true; };
  }, [project.id]);

  useEffect(() => {
    if (!serverLoaded) return;
    setSaveLabel("Salvando…");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const board: CanvasBoard = { version: 2, viewport, nodes, edges };
      void persistBoard(board).then(() => setSaveLabel("Salvo automaticamente")).catch(() => setSaveLabel("Erro ao salvar"));
    }, 240);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [edges, nodes, persistBoard, serverLoaded, viewport]);

  useEffect(() => () => { for (const timer of pollTimers.current) window.clearTimeout(timer); pollTimers.current.clear(); }, []);
  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const measure = () => {
      const next: Record<string, NodeSize> = {};
      for (const element of world.querySelectorAll<HTMLElement>("[data-canvas-node-id]")) {
        const id = element.dataset.canvasNodeId;
        if (id) next[id] = { width: element.offsetWidth, height: element.offsetHeight };
      }
      setNodeSizes((current) => {
        const currentKeys = Object.keys(current);
        const nextKeys = Object.keys(next);
        if (currentKeys.length === nextKeys.length && nextKeys.every((id) => current[id]?.width === next[id].width && current[id]?.height === next[id].height)) return current;
        return next;
      });
    };
    const observer = new ResizeObserver(measure);
    for (const element of world.querySelectorAll<HTMLElement>("[data-canvas-node-id]")) observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [nodes.length]);

  const applyRun = useCallback((run: GenerationRun) => {
    const resultNodeId = `result-${run.id}`;
    setNodes((current) => {
      const source = current.find((node) => node.id === run.sourceNodeId);
      const updated = current.map((node) => node.id === run.sourceNodeId ? { ...node, runId: run.id, runStatus: run.status, progress: run.progress, stage: run.errorMessage || run.stage, actualCredits: run.actualCredits } : node);
      if (!source || !isTerminalRunStatus(run.status) || updated.some((node) => node.id === resultNodeId)) return updated;
      const successful = run.items.filter((item) => item.status === "completed" && item.resultAssetId && item.request.purpose === "output");
      if (!successful.length) return updated;
      const sourceWidth = nodeSizes[source.id]?.width ?? NODE_W;
      if (run.kind === "image_batch") {
        const result = makeNode("result_batch", source.x + sourceWidth + 140, source.y);
        result.id = resultNodeId;
        result.resultItems = successful.map((item) => ({ id: item.id, assetId: item.resultAssetId!, assetUrl: `/api/assets/${item.resultAssetId}/content`, name: `Resultado ${item.ordinal + 1}`, status: item.status }));
        result.runId = run.id; result.runStatus = run.status; result.progress = run.progress; result.stage = run.stage;
        return [...updated, result];
      }
      const first = successful[0];
      const kind: CanvasNodeKind = run.kind.startsWith("video_") ? "result_video" : "result_image";
      const result = makeNode(kind, source.x + sourceWidth + 140, source.y);
      result.id = resultNodeId; result.assetId = first.resultAssetId!; result.assetUrl = `/api/assets/${first.resultAssetId}/content`;
      result.assetMediaKind = kind === "result_video" ? "video" : "image";
      result.runId = run.id; result.runStatus = run.status; result.progress = run.progress; result.stage = run.stage; result.actualCredits = run.actualCredits;
      return [...updated, result];
    });
    if (["completed", "partial"].includes(run.status)) {
      setEdges((current) => current.some((edge) => edge.id === `result-edge-${run.id}`) ? current : [...current, { id: `result-edge-${run.id}`, source: run.sourceNodeId, target: resultNodeId, role: "result" }]);
      notify(run.kind === "image_batch" ? `${run.completedCount}/${run.itemCount} imagens concluídas` : "Geração concluída");
    }
    if (run.status === "failed") notify(run.errorMessage || "A geração falhou");
    if (run.status === "cancelled") notify("Geração cancelada");
  }, [nodeSizes, notify]);

  const pollRun = useCallback((runId: string) => {
    if (trackedRuns.current.has(runId)) return;
    trackedRuns.current.add(runId);
    let failures = 0;
    const tick = async () => {
      let delay = 1500;
      try {
        const response = await fetch(`/api/generation-runs/${runId}`);
        if (!response.ok) throw new Error("run_poll_failed");
        const payload = await response.json() as { run: GenerationRun };
        failures = 0;
        applyRun(payload.run);
        if (isTerminalRunStatus(payload.run.status)) { trackedRuns.current.delete(runId); return; }
      } catch {
        failures += 1;
        delay = Math.min(1500 * (2 ** Math.min(failures, 4)), 15000);
      }
      const timer = window.setTimeout(() => { pollTimers.current.delete(timer); void tick(); }, delay); pollTimers.current.add(timer);
    };
    void tick();
  }, [applyRun]);

  useEffect(() => {
    if (!serverLoaded) return;
    for (const node of nodes) if (node.runId && node.runStatus && !isTerminalRunStatus(node.runStatus)) pollRun(node.runId);
  }, [nodes, pollRun, serverLoaded]);

  const assetForRoles = useCallback((nodeId: string, roles: CanvasEdgeRole[]) => {
    const edge = edges.find((item) => item.target === nodeId && roles.includes(item.role));
    return edge ? nodeMap.get(edge.source)?.assetId : undefined;
  }, [edges, nodeMap]);
  const hasRole = useCallback((nodeId: string, role: CanvasEdgeRole) => edges.some((edge) => edge.target === nodeId && edge.role === role), [edges]);

  const requestQuote = useCallback(async (node: CanvasNode) => {
    if (node.kind !== "video_replicate" && node.kind !== "video_animate") return;
    const engine = node.videoEngine ?? "kling";
    const sourceAssetId = node.kind === "video_replicate" ? assetForRoles(node.id, ["source"]) : assetForRoles(node.id, ["anchor", "source"]);
    const durationSeconds = node.kind === "video_animate" ? node.videoDurationSeconds ?? 5 : 0;
    const key = `${node.kind}:${engine}:${durationSeconds}:${sourceAssetId ?? "none"}`;
    if (requestedQuotes.current.get(node.id) === key) return;
    requestedQuotes.current.set(node.id, key);
    if (!sourceAssetId) { updateNode(node.id, { estimatedCredits: null }); return; }
    try {
      const response = await fetch("/api/video-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: node.kind, engine, durationSeconds, sourceAssetId }),
      });
      const payload = await response.json() as VideoQuoteResponse;
      if (!response.ok || !payload.quote) throw new Error(payload.error || "video_quote_failed");
      updateNode(node.id, { estimatedCredits: payload.quote.estimatedCredits, videoDurationSeconds: payload.quote.durationSeconds });
    } catch { updateNode(node.id, { estimatedCredits: null }); }
  }, [assetForRoles, updateNode]);

  useEffect(() => { for (const node of nodes) void requestQuote(node); }, [nodes, requestQuote]);

  const startGeneration = useCallback(async (nodeId: string) => {
    try {
      const board: CanvasBoard = { version: 2, viewport, nodes, edges };
      setSaveLabel("Salvando…"); await persistBoard(board); setSaveLabel("Salvo automaticamente");
      const response = await fetch("/api/generation-runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: project.id, sourceNodeId: nodeId }) });
      const payload = await response.json().catch(() => ({})) as { run?: GenerationRun; error?: string; message?: string; credits?: number; requiredCredits?: number };
      if (!response.ok || !payload.run) {
        if (payload.error === "generation_already_active") throw new Error("Já existe uma geração em andamento neste bloco.");
        if (payload.error === "poyo_insufficient_credits") throw new Error(`Saldo PoYo insuficiente: ${payload.credits ?? 0} créditos; esta geração precisa de ${payload.requiredCredits ?? 0}.`);
        if (payload.error === "POYO_API_KEY_not_configured") throw new Error("A chave da PoYo ainda não está configurada no Studio.");
        if (payload.error === "dna_profile_required") throw new Error("Conecte o bloco DNA MAJU antes de gerar com a identidade da MAJU.");
        throw new Error(payload.message || payload.error || "Não foi possível iniciar a geração.");
      }
      applyRun(payload.run); pollRun(payload.run.id);
      notify(payload.run.kind === "image_batch" ? `Lote enviado: ${payload.run.itemCount} imagens` : payload.run.kind === "video_replicate" && payload.run.itemCount === 2 ? "Criando âncora MAJU antes do vídeo" : "Geração enviada");
    } catch (error) { notify(error instanceof Error ? error.message : "Falha ao iniciar geração"); }
  }, [applyRun, edges, nodes, notify, persistBoard, pollRun, project.id, viewport]);

  const batchCountFor = useCallback((nodeId: string) => {
    let total = 0;
    for (const edge of edges) if (edge.target === nodeId && edge.role === "batch") {
      const source = nodeMap.get(edge.source);
      total += source?.referenceItems?.length ?? source?.resultItems?.length ?? 0;
    }
    return total;
  }, [edges, nodeMap]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return { x: 0, y: 0 };
    return { x: (clientX - rect.left - viewport.x) / viewport.zoom, y: (clientY - rect.top - viewport.y) / viewport.zoom };
  }, [viewport]);
  const addNode = useCallback((kind: CanvasNodeKind) => {
    const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return;
    const center = screenToWorld(rect.left + rect.width * .52, rect.top + rect.height * .46);
    setNodes((current) => [...current, makeNode(kind, center.x - NODE_W / 2, center.y - 80)]); setPaletteOpen(false);
  }, [screenToWorld]);
  const deleteEdge = useCallback((id: string) => {
    setEdges((current) => current.filter((edge) => edge.id !== id));
    setSelectedEdgeId((current) => current === id ? null : current);
    setEdgeMenu((current) => current?.edgeId === id ? null : current);
  }, []);
  const deleteNode = useCallback((id: string) => {
    setNodes((current) => current.filter((node) => node.id !== id));
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id));
    setSelectedNodeId((current) => current === id ? null : current);
    setSelectedEdgeId(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const activeElement = document.activeElement as HTMLElement | null;
      if (activeElement && (activeElement.tagName === "TEXTAREA" || activeElement.tagName === "INPUT" || activeElement.isContentEditable)) return;
      if (selectedEdgeId) { event.preventDefault(); deleteEdge(selectedEdgeId); notify("Ligação excluída"); return; }
      if (!selectedNodeId) return;
      event.preventDefault(); deleteNode(selectedNodeId); notify("Bloco excluído");
    };
    window.addEventListener("keydown", onKeyDown); return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteEdge, deleteNode, notify, selectedEdgeId, selectedNodeId]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.ctrlKey) { setViewport((current) => ({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY })); return; }
      const rect = canvas.getBoundingClientRect();
      setViewport((current) => { const old = current.zoom; const zoom = Math.max(.25, Math.min(1.6, old * Math.exp(-event.deltaY * .01))); const mx = event.clientX - rect.left; const my = event.clientY - rect.top; return { zoom, x: mx - (mx - current.x) * (zoom / old), y: my - (my - current.y) * (zoom / old) }; });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false }); return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (drag) updateNode(drag.id, { x: drag.nodeX + (event.clientX - drag.startX) / viewport.zoom, y: drag.nodeY + (event.clientY - drag.startY) / viewport.zoom });
      if (pan) setViewport((current) => ({ ...current, x: pan.viewX + event.clientX - pan.startX, y: pan.viewY + event.clientY - pan.startY }));
      if (connecting) setConnecting((current) => current ? { ...current, x: event.clientX, y: event.clientY } : current);
    };
    const onUp = () => { setDrag(null); setPan(null); };
    window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp);
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
  }, [connecting, drag, pan, updateNode, viewport.zoom]);

  const connectTo = useCallback((targetId: string) => {
    if (!connecting) return;
    const source = nodeMap.get(connecting.sourceId); const target = nodeMap.get(targetId);
    if (!source || !target || source.id === target.id) return setConnecting(null);
    if (!canConnectCanvasNodes(source.kind, target.kind)) { notify("Essa ligação não é permitida"); return setConnecting(null); }
    if (edges.some((edge) => edge.source === source.id && edge.target === target.id)) { notify("Esses blocos já estão conectados"); return setConnecting(null); }
    const edge: CanvasEdge = { id: crypto.randomUUID(), source: source.id, target: target.id, role: defaultCanvasEdgeRole(source.kind, target.kind) };
    setEdges((current) => [...current, edge]);
    setSelectedNodeId(null);
    setSelectedEdgeId(edge.id);
    setConnecting(null);
    notify("Ligação criada");
  }, [connecting, edges, nodeMap, notify]);

  const edgeGeometry = useCallback((edge: CanvasEdge) => {
    const source = nodeMap.get(edge.source); const target = nodeMap.get(edge.target); if (!source || !target) return null;
    const sourceSize = nodeSizes[source.id] ?? { width: NODE_W, height: 240 };
    const targetSize = nodeSizes[target.id] ?? { width: NODE_W, height: 240 };
    const x1 = source.x + sourceSize.width; const y1 = source.y + sourceSize.height / 2; const x2 = target.x; const y2 = target.y + targetSize.height / 2; const mid = (x1 + x2) / 2;
    return { x1, y1, x2, y2, mid, labelX: (x1 + x2) / 2, labelY: (y1 + y2) / 2 };
  }, [nodeMap, nodeSizes]);
  const isActive = (node: CanvasNode) => !!node.runStatus && !isTerminalRunStatus(node.runStatus);

  return <div className="canvasPage">
    <header className="canvasTopbar"><div className="canvasBrandWrap"><button className="canvasBrand" type="button" onClick={onExit}>MAJU STUDIO</button><span className="canvasProjectName">{project.name}</span></div><div className="canvasTopActions"><span className="canvasSaveState">{saveLabel}</span><button className="canvasTopButton" type="button" onClick={onTheme}>Tema</button><button className="canvasTopButton" type="button" onClick={onExit}>Voltar</button></div></header>
    <div ref={canvasRef} className={`canvasViewport ${pan ? "panning" : ""}`} onPointerDown={(event) => { if ((event.target as HTMLElement).closest(".canvasNode,.canvasPalette,.canvasZoom,.edgeRoleButton,.canvasEdgeHit")) return; setSelectedNodeId(null); setSelectedEdgeId(null); setEdgeMenu(null); setPan({ startX: event.clientX, startY: event.clientY, viewX: viewport.x, viewY: viewport.y }); }}>
      <div ref={worldRef} className="canvasWorld" style={{ width: WORLD_W, height: WORLD_H, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}>
        <svg className="canvasEdges" width={WORLD_W} height={WORLD_H}>
          {edges.map((edge) => {
            const g = edgeGeometry(edge); if (!g) return null;
            const path = `M ${g.x1} ${g.y1} C ${g.mid} ${g.y1}, ${g.mid} ${g.y2}, ${g.x2} ${g.y2}`;
            const selected = selectedEdgeId === edge.id;
            return <g key={edge.id}>
              <path d={path} className={`canvasEdgePath ${selected ? "selected" : ""}`} />
              <path d={path} className="canvasEdgeHit" onPointerDown={(event) => { event.stopPropagation(); setSelectedNodeId(null); setSelectedEdgeId(edge.id); setEdgeMenu(null); }} onDoubleClick={(event) => { event.stopPropagation(); deleteEdge(edge.id); notify("Ligação excluída"); }} />
              <foreignObject x={g.labelX - 55} y={g.labelY - 15} width="110" height="30"><button className={`edgeRoleButton ${selected ? "selected" : ""}`} type="button" onClick={(event) => { event.stopPropagation(); setSelectedNodeId(null); setSelectedEdgeId(edge.id); setEdgeMenu({ edgeId: edge.id, x: event.clientX, y: event.clientY }); }} onDoubleClick={(event) => { event.stopPropagation(); deleteEdge(edge.id); notify("Ligação excluída"); }}>{ROLE_LABEL[edge.role]}</button></foreignObject>
            </g>;
          })}
          {connecting && (() => { const source = nodeMap.get(connecting.sourceId); const point = screenToWorld(connecting.x, connecting.y); if (!source) return null; const sourceSize = nodeSizes[source.id] ?? { width: NODE_W, height: 240 }; const x1 = source.x + sourceSize.width; const y1 = source.y + sourceSize.height / 2; const mid = (x1 + point.x) / 2; return <path d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${point.y}, ${point.x} ${point.y}`} className="canvasEdgePath canvasEdgeDraft" />; })()}
        </svg>
        {nodes.map((node) => {
          const compatible = connecting && connecting.sourceId !== node.id && canConnectCanvasNodes(nodeMap.get(connecting.sourceId)?.kind ?? "note", node.kind);
          const batchCount = node.kind === "image" ? batchCountFor(node.id) : 0;
          const manualAnchor = node.kind === "video_replicate" && hasRole(node.id, "anchor");
          const dnaConnected = hasRole(node.id, "identity");
          const replicateSource = node.kind === "video_replicate" ? assetForRoles(node.id, ["source"]) : undefined;
          const animateSource = node.kind === "video_animate" ? assetForRoles(node.id, ["anchor", "source"]) : undefined;
          return <article key={node.id} data-canvas-node-id={node.id} className={`canvasNode canvasNode-${node.kind} ${selectedNodeId === node.id ? "selected" : ""} ${compatible ? "connectable" : ""}`} style={{ left: node.x, top: node.y }} onPointerDown={(event) => { event.stopPropagation(); setSelectedNodeId(node.id); setSelectedEdgeId(null); setEdgeMenu(null); }}>
            <button className="canvasPort canvasPortIn" type="button" aria-label="Entrada" onPointerUp={(event) => { event.stopPropagation(); connectTo(node.id); }} />
            <button className="canvasPort canvasPortOut" type="button" aria-label="Criar ligação" onPointerDown={(event) => { event.stopPropagation(); setSelectedNodeId(node.id); setSelectedEdgeId(null); setConnecting({ sourceId: node.id, x: event.clientX, y: event.clientY }); }} />
            <div className="canvasNodeHeader" onPointerDown={(event) => { if ((event.target as HTMLElement).closest("button")) return; event.stopPropagation(); setDrag({ id: node.id, startX: event.clientX, startY: event.clientY, nodeX: node.x, nodeY: node.y }); }}><div className="canvasNodeHeading"><span className="canvasNodeIcon" /><div><strong>{node.title}</strong><span>{NODE_LABEL[node.kind]}</span></div></div><button className="canvasDeleteNode" type="button" onClick={() => deleteNode(node.id)} aria-label="Excluir bloco">×</button></div>
            <div className="canvasNodeBody">
              {node.kind === "text" && <textarea className="canvasTextarea" placeholder="Descreva aqui o que você quer criar..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} />}
              {node.kind === "note" && <textarea className="canvasTextarea canvasNote" placeholder="Nova nota..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} />}
              {node.kind === "upload" && <CanvasUploadControl projectId={project.id} node={node} onChange={(patch) => updateNode(node.id, patch)} onNotify={notify} />}
              {node.kind === "reference_batch" && <CanvasBatchUploadControl projectId={project.id} node={node} onChange={(patch) => updateNode(node.id, patch)} onNotify={notify} />}
              {node.kind === "dna" && <CanvasDnaPreview />}
              {node.kind === "image" && <><div className="canvasSectionLabel">DIREÇÃO</div><textarea className="canvasTextarea compact" placeholder="Explique o que deve mudar ou ser preservado..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} /><div className="canvasSetting"><span>Composição</span><StudioSelect ariaLabel="Composição da imagem" value={node.composition} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }]} onChange={(value) => updateNode(node.id, { composition: value as CanvasNode["composition"] })} /></div><div className="canvasSetting"><span>Roupa</span><StudioSelect ariaLabel="Roupa da imagem" value={node.clothes} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }, { value: "replace", label: "Trocar" }]} onChange={(value) => updateNode(node.id, { clothes: value as CanvasNode["clothes"] })} /></div><div className="canvasSetting"><span>Cenário</span><StudioSelect ariaLabel="Cenário da imagem" value={node.scene} options={[{ value: "free", label: "Livre" }, { value: "preserve", label: "Preservar" }, { value: "replace", label: "Trocar" }]} onChange={(value) => updateNode(node.id, { scene: value as CanvasNode["scene"] })} /></div><div className="canvasSetting"><span>Identidade</span><span>{dnaConnected ? "MAJU · via DNA conectado" : "Livre · conecte DNA MAJU para usar identidade"}</span></div><div className="canvasStatus"><i /> {batchCount ? `Modo em massa · ${batchCount} referências → ${batchCount} resultados` : "Modo único · referências classificáveis pelas ligações"}</div><button className="canvasActionButton primary" type="button" disabled={isActive(node) || (batchCount === 0 && !node.text && !edges.some((edge) => edge.target === node.id))} onClick={() => void startGeneration(node.id)}>{isActive(node) ? `${node.progress ?? 0}%` : batchCount ? `Gerar ${batchCount} imagens` : "Gerar imagem"}</button>{node.progress !== undefined && <div className="canvasStatus"><i /> {node.progress}% · {node.stage}</div>}</>}
              {node.kind === "video_replicate" && <>{replicateSource ? <video className="canvasMediaPreview" src={`/api/assets/${replicateSource}/content`} muted controls preload="metadata" /> : <div className="canvasMediaEmpty video">Conecte o vídeo de movimento</div>}<div className="canvasSectionLabel">DIREÇÃO</div><textarea className="canvasTextarea compact" placeholder="Como a MAJU deve seguir o vídeo..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} /><div className="canvasSetting"><span>Engine</span><StudioSelect ariaLabel="Engine do vídeo replicado" value={node.videoEngine ?? "kling"} options={[{ value: "kling", label: "Kling" }, { value: "seed", label: "Seed" }]} onChange={(value) => updateNode(node.id, { videoEngine: value as CanvasNode["videoEngine"], estimatedCredits: null, actualCredits: null })} /></div><div className="canvasSetting"><span>Duração</span><span>{node.videoDurationSeconds ? `${node.videoDurationSeconds.toFixed(1)}s · vídeo fonte` : "Conecte o vídeo fonte"}</span></div><div className="canvasSetting"><span>Âncora</span><span>{manualAnchor ? "Manual · imagem conectada" : "Automática · ChatGPT"}</span></div><div className="canvasVideoCost"><strong>{node.actualCredits != null ? `${node.actualCredits} créditos usados` : node.estimatedCredits == null ? "Conecte uma fonte válida para cotar" : `${node.estimatedCredits} créditos estimados`}</strong><span>PoYo · 720p · {node.actualCredits != null ? "custo real retornado pelo provider" : "saldo validado antes do envio pago"}</span></div><button className="canvasActionButton primary" type="button" disabled={isActive(node) || node.estimatedCredits == null} onClick={() => void startGeneration(node.id)}>{isActive(node) ? `${node.progress ?? 0}%` : "Replicar vídeo"}</button>{node.progress !== undefined && <div className="canvasStatus"><i /> {node.progress}% · {node.stage}</div>}</>}
              {node.kind === "video_animate" && <>{animateSource ? <img className="canvasMediaPreview" src={`/api/assets/${animateSource}/content`} alt="Imagem para animar" /> : <div className="canvasMediaEmpty">Conecte a imagem para animar</div>}<div className="canvasSectionLabel">DIREÇÃO</div><textarea className="canvasTextarea compact" placeholder="Como esta imagem deve ganhar movimento..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} /><div className="canvasSetting"><span>Engine</span><StudioSelect ariaLabel="Engine da animação" value={node.videoEngine ?? "kling"} options={[{ value: "kling", label: "Kling" }, { value: "seed", label: "Seed" }]} onChange={(value) => updateNode(node.id, { videoEngine: value as CanvasNode["videoEngine"], estimatedCredits: null, actualCredits: null })} /></div><div className="canvasSetting"><span>Duração</span><StudioSelect ariaLabel="Duração da animação" value={String(node.videoDurationSeconds ?? 5)} options={(node.videoEngine === "kling" ? [5, 10] : [4, 5, 6, 8, 10, 12, 15]).map((value) => ({ value: String(value), label: `${value}s` }))} onChange={(value) => updateNode(node.id, { videoDurationSeconds: Number(value), estimatedCredits: null, actualCredits: null })} /></div><div className="canvasVideoCost"><strong>{node.actualCredits != null ? `${node.actualCredits} créditos usados` : node.estimatedCredits == null ? "Conecte uma fonte válida para cotar" : `${node.estimatedCredits} créditos estimados`}</strong><span>PoYo · 720p · {node.actualCredits != null ? "custo real retornado pelo provider" : "saldo validado antes do envio pago"}</span></div><button className="canvasActionButton primary" type="button" disabled={isActive(node) || node.estimatedCredits == null} onClick={() => void startGeneration(node.id)}>{isActive(node) ? `${node.progress ?? 0}%` : "Animar imagem"}</button>{node.progress !== undefined && <div className="canvasStatus"><i /> {node.progress}% · {node.stage}</div>}</>}
              {node.kind === "result_image" && <><img className="canvasMediaPreview result" src={node.assetUrl} alt="Resultado gerado" /><div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => addNode("image")}>Usar como referência</button><button className="canvasActionButton" type="button" onClick={() => addNode("video_animate")}>Animar</button></div></>}
              {node.kind === "result_batch" && <><div className="canvasResultGrid">{(node.resultItems ?? []).map((item) => <img key={item.id} src={item.assetUrl} alt={item.name ?? "Resultado"} />)}</div><div className="canvasStatus"><i /> {(node.resultItems ?? []).length} resultados agrupados</div></>}
              {node.kind === "result_video" && <>{node.assetUrl ? <video className="canvasMediaPreview" src={node.assetUrl} controls preload="metadata" /> : <div className="canvasMediaEmpty video">Vídeo indisponível</div>}{node.actualCredits != null && <div className="canvasStatus"><i /> {node.actualCredits} créditos usados</div>}</>}
            </div>
          </article>;
        })}
      </div>
      <aside className={`canvasPalette ${paletteOpen ? "open" : ""}`} onMouseEnter={() => setPaletteOpen(true)} onMouseLeave={() => setPaletteOpen(false)}><button className="canvasPaletteTrigger" type="button" onClick={() => setPaletteOpen((current) => !current)} aria-label="Abrir blocos">＋</button><div className="canvasPaletteContent"><div className="canvasPaletteTitle">CRIAR BLOCO</div><div className="canvasPaletteGrid">{PALETTE_KINDS.map((kind) => <button key={kind} type="button" onClick={() => addNode(kind)}><strong>{NODE_LABEL[kind]}</strong><span>{paletteDescription(kind)}</span></button>)}</div></div></aside>
      <div className="canvasZoom"><button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: Math.max(.25, current.zoom - .1) }))}>−</button><span>{Math.round(viewport.zoom * 100)}%</span><button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: Math.min(1.6, current.zoom + .1) }))}>＋</button><button type="button" className="fit" onClick={() => setViewport({ x: 0, y: 0, zoom: .8 })}>Ajustar</button></div>
    </div>
    {edgeMenu && (() => { const edge = edges.find((item) => item.id === edgeMenu.edgeId); const target = edge ? nodeMap.get(edge.target) : null; if (!edge || !target) return null; return <div className="canvasEdgeMenu" style={{ left: Math.min(edgeMenu.x, window.innerWidth - 210), top: Math.min(edgeMenu.y, window.innerHeight - 300) }}>{canvasRolesForTarget(target.kind).map((role) => <button key={role} className={edge.role === role ? "active" : ""} type="button" onClick={() => { setEdges((current) => current.map((item) => item.id === edge.id ? { ...item, role } : item)); setEdgeMenu(null); }}>{ROLE_LABEL[role]}</button>)}<button className="danger" type="button" onClick={() => { deleteEdge(edge.id); notify("Ligação excluída"); }}>Remover ligação</button></div>; })()}
    {connecting && <div className="canvasConnectionHint">Solte na entrada de um bloco compatível.</div>}{toast && <div className="canvasToast">{toast}</div>}
  </div>;
}
