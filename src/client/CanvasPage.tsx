import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "../shared/projects";
import {
  EMPTY_CANVAS_BOARD,
  canConnectCanvasNodes,
  canvasRolesForTarget,
  defaultCanvasEdgeRole,
  parseCanvasBoard,
  type CanvasBoard,
  type CanvasEdge,
  type CanvasEdgeRole,
  type CanvasGroup,
  type CanvasNode,
  type CanvasNodeKind,
} from "../shared/canvas";
import { CanvasBatchUploadControl } from "./CanvasBatchUploadControl";
import { CanvasContextInspector } from "./CanvasContextInspector";
import { CanvasDnaPreview } from "./CanvasDnaPreview";
import { CanvasMediaContextBar } from "./CanvasMediaContextBar";
import { CanvasUploadControl } from "./CanvasUploadControl";
import { ProviderCreditsCard } from "./ProviderCreditsCard";
import {
  applyCanvasHistory,
  copyCanvasSelection,
  createCanvasHistory,
  deleteCanvasSelection,
  pasteCanvasSelection,
  pushCanvasHistory,
  redoCanvasHistory,
  undoCanvasHistory,
  type CanvasHistory,
  type CanvasSelectionPayload,
} from "./canvas-editing";
import {
  addNodesToCanvasGroup,
  createCanvasGroup,
  removeNodesFromCanvasGroup,
  renameCanvasGroup,
  setCanvasGroupCollapsed,
  ungroupCanvasGroup,
  canvasGroupBounds,
} from "./canvas-groups";
import { canvasEdgeAnchors, collapsedGroupExternalEdgeCount } from "./canvas-edge-routing";
import { coalesceLegacyCanvasResults } from "./canvas-inline-results";
import {
  autoArrangeCanvasFlow,
  nudgeCanvasSelection,
  organizeCanvasSelection,
  snapCanvasDelta,
  type CanvasOrganizeAction,
  type CanvasSnapGuide,
} from "./canvas-organize";
import {
  executeCanvasImageAnimation,
  executeCanvasImageGeneration,
  executeCanvasVideoReplication,
  type GenerationExecutionStatus,
} from "./generation-client";
import {
  DEFAULT_IMAGE_ANIMATION_CONFIG,
  estimatedImageAnimationCredits,
} from "../shared/image-animation-config";
import {
  DEFAULT_IMAGE_GENERATION_CONFIG,
  estimatedImageCredits,
} from "../shared/image-generation-config";
import {
  DEFAULT_MOTION_VIDEO_CONFIG,
  estimatedMotionCredits,
} from "../shared/video-generation-config";
import "./canvas.css";
import "./canvas-contextual.css";
import "./canvas-recovery.css";
import "./canvas-groups.css";
import "./canvas-inline-results.css";

// The full advanced pipelines remain owned by CanvasMotionTransferControl and
// CanvasImageAnimationControl, rendered through CanvasContextInspector.

type Theme = "light" | "dark";
type Props = { project: Project; theme: Theme; onTheme: () => void; onExit: () => void };
type DragState = {
  ids: string[];
  startX: number;
  startY: number;
  origins: Record<string, { x: number; y: number }>;
  beforeBoard: CanvasBoard;
} | null;
type PanState = { startX: number; startY: number; viewX: number; viewY: number } | null;
type MarqueeState = {
  startX: number;
  startY: number;
  x: number;
  y: number;
  additive: boolean;
} | null;
type ConnectionState = { sourceId: string; x: number; y: number } | null;
type EdgeMenuState = { edgeId: string; x: number; y: number } | null;
type NodeMenuState = { nodeId: string; x: number; y: number } | null;
type NodeSize = { width: number; height: number };

const WORLD_W = 7000;
const WORLD_H = 5000;
const NODE_W = 190;
const COMPOSER_W = 392;
const COMPOSER_H = 320;
const COMPOSER_GAP = 10;
const DRAG_NODE_MIME = "application/x-majustudio-node-kind";
const NODE_LABEL: Record<CanvasNodeKind, string> = {
  text: "Texto", image: "Imagem", reference_batch: "Lote de Referências", upload: "Upload", dna: "DNA MAJU",
  video_replicate: "Vídeo", video_animate: "Vídeo", result_image: "Resultado imagem",
  result_batch: "Resultado em Massa", result_video: "Resultado vídeo", note: "Nota",
};
const ROLE_LABEL: Record<CanvasEdgeRole, string> = {
  prompt: "Prompt", reference: "Referência", composition: "Composição", clothes: "Roupa", scene: "Cenário",
  face: "Rosto", body: "Corpo", identity: "Identidade", source: "Fonte", anchor: "Âncora", frame: "Frame",
  batch: "Lote", other: "Outra", result: "Resultado",
};
const PALETTE_KINDS: CanvasNodeKind[] = ["upload", "text", "image", "video_animate"];

function makeNode(kind: CanvasNodeKind, x: number, y: number): CanvasNode {
  const isVideo = kind === "video_replicate" || kind === "video_animate";
  return {
    id: crypto.randomUUID(), kind, x, y, title: NODE_LABEL[kind], text: "",
    composition: "free", clothes: "free", scene: "free", identity: "maju",
    referenceItems: kind === "reference_batch" ? [] : undefined,
    resultItems: kind === "result_batch" ? [] : undefined,
    videoEngine: isVideo ? "kling" : undefined,
    videoDurationSeconds: kind === "video_animate" ? 5 : undefined,
    videoGenerationConfig: kind === "video_replicate" ? { ...DEFAULT_MOTION_VIDEO_CONFIG } : undefined,
    imageAnimationConfig: kind === "video_animate" ? { ...DEFAULT_IMAGE_ANIMATION_CONFIG } : undefined,
    estimatedCredits: undefined,
    imageGenerationConfig: kind === "image" ? { ...DEFAULT_IMAGE_GENERATION_CONFIG } : undefined,
  };
}

function storageKey(projectId: string) { return `majustudio-canvas:${projectId}`; }
function loadBoard(projectId: string): CanvasBoard {
  try { return parseCanvasBoard(JSON.parse(localStorage.getItem(storageKey(projectId)) || "null")) ?? structuredClone(EMPTY_CANVAS_BOARD); }
  catch { return structuredClone(EMPTY_CANVAS_BOARD); }
}
function paletteDescription(kind: CanvasNodeKind) {
  if (kind === "video_animate") return "Criar vídeo";
  if (kind === "image") return "Criar imagem";
  if (kind === "text") return "Adicionar texto";
  return "Enviar mídia";
}
function displayNodeTitle(node: CanvasNode) {
  if (node.kind === "image") return "Imagem";
  if (node.kind === "video_animate" || node.kind === "video_replicate") return "Vídeo";
  return node.title;
}
function smoothEdgePath(x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  if (dx >= 40) {
    const handle = Math.max(28, Math.min(96, dx * .42));
    return { path: `M ${x1} ${y1} C ${x1 + handle} ${y1}, ${x2 - handle} ${y2}, ${x2} ${y2}`, labelX: (x1 + x2) / 2, labelY: (y1 + y2) / 2 };
  }
  const detourX = Math.max(x1, x2) + 44;
  const midY = (y1 + y2) / 2;
  return {
    path: `M ${x1} ${y1} C ${x1 + 24} ${y1}, ${detourX} ${y1}, ${detourX} ${midY} C ${detourX} ${y2}, ${x2 - 24} ${y2}, ${x2} ${y2}`,
    labelX: detourX, labelY: midY,
  };
}
function qualityLabel(value: string) {
  return value === "xhigh" ? "XHigh" : value === "max" ? "Max" : value[0].toUpperCase() + value.slice(1);
}
function movementLabel(value: string) {
  return value === "subtle" ? "Sutil" : value === "dynamic" ? "Dinâmico" : "Natural";
}
function nodePatchForGenerationStatus(status: GenerationExecutionStatus): Partial<CanvasNode> {
  return {
    runId: status.jobId,
    runStatus: status.status === "succeeded" ? "completed" : status.status === "failed" ? "failed" : status.status === "running" ? "running" : "pending",
    progress: status.progress,
    stage: status.stage,
  };
}
function withCompletedSource(board: CanvasBoard, nodeId: string, jobId: string): CanvasBoard {
  return {
    ...board,
    nodes: board.nodes.map((node) => node.id === nodeId ? { ...node, runId: jobId, runStatus: "completed", progress: 100, stage: "Concluído" } : node),
  };
}
function isGenerationPending(node: CanvasNode) {
  return node.runStatus === "pending" || node.runStatus === "claimed" || node.runStatus === "running";
}
function generationFailureStage(error: unknown) {
  const message = error instanceof Error ? error.message : "Erro na geração";
  const code = typeof error === "object" && error !== null && "code" in error && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "";
  return code && code !== message ? `${message} · ${code}` : message;
}
function compactGenerationStatus(node: CanvasNode, running: boolean) {
  const pending = isGenerationPending(node);
  const failed = node.runStatus === "failed";
  const completed = node.runStatus === "completed";
  if (!running && !pending && !failed && !completed) return null;
  return <div className={`canvasStatus${failed ? " failed" : running || pending ? " running" : ""}`}><i /> {node.stage || (failed ? "Erro na geração" : completed ? "Concluído" : "Gerando")}{completed && node.progress === 100 ? " · 100%" : ""}</div>;
}

export function CanvasPage({ project, theme, onTheme, onExit }: Props) {
  const initial = useRef(loadBoard(project.id));
  const [nodes, setNodes] = useState<CanvasNode[]>(initial.current.nodes);
  const [edges, setEdges] = useState<CanvasEdge[]>(initial.current.edges);
  const [groups, setGroups] = useState<CanvasGroup[]>(initial.current.groups ?? []);
  const [viewport, setViewport] = useState(initial.current.viewport);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(() => new Set());
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  const [pan, setPan] = useState<PanState>(null);
  const [marquee, setMarquee] = useState<MarqueeState>(null);
  const [connecting, setConnecting] = useState<ConnectionState>(null);
  const [edgeMenu, setEdgeMenu] = useState<EdgeMenuState>(null);
  const [nodeMenu, setNodeMenu] = useState<NodeMenuState>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState("Carregando…");
  const [toast, setToast] = useState("");
  const [serverLoaded, setServerLoaded] = useState(false);
  const [nodeSizes, setNodeSizes] = useState<Record<string, NodeSize>>({});
  const [snapGuides, setSnapGuides] = useState<CanvasSnapGuide[]>([]);
  const [runningGenerationNodeIds, setRunningGenerationNodeIds] = useState<Set<string>>(() => new Set());
  const canvasRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);
  const autoRecoveredProjectId = useRef<string | null>(null);
  const clipboardRef = useRef<CanvasSelectionPayload | null>(null);
  const historyRef = useRef<CanvasHistory>(createCanvasHistory(initial.current));
  void theme;

  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2400); }, []);
  const updateNode = useCallback((id: string, patch: Partial<CanvasNode>) => setNodes((current) => current.map((node) => node.id === id ? { ...node, ...patch } : node)), []);
  const markGenerationRunning = useCallback((nodeId: string, running: boolean) => {
    setRunningGenerationNodeIds((current) => {
      const next = new Set(current);
      if (running) next.add(nodeId); else next.delete(nodeId);
      return next;
    });
  }, []);
  const applyServerBoard = useCallback((incoming: CanvasBoard) => {
    const board = coalesceLegacyCanvasResults(incoming);
    setNodes(board.nodes);
    setEdges(board.edges);
    setGroups(board.groups ?? []);
    setViewport(board.viewport);
    setSelectedNodeId(null);
    setSelectedNodeIds(new Set());
    historyRef.current = createCanvasHistory(board);
    localStorage.setItem(storageKey(project.id), JSON.stringify(board));
  }, [project.id]);
  const persistBoard = useCallback(async (board: CanvasBoard) => {
    localStorage.setItem(storageKey(project.id), JSON.stringify(board));
    const response = await fetch(`/api/projects/${project.id}/canvas`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ board }) });
    if (!response.ok) throw new Error("canvas_save_failed");
  }, [project.id]);

  const currentBoard = useCallback((): CanvasBoard => ({ version: 2, viewport, nodes, edges, groups }), [edges, groups, nodes, viewport]);
  const commitGraph = useCallback((nextBoard: CanvasBoard) => {
    const syncedPresent = createCanvasHistory(currentBoard()).present;
    historyRef.current = pushCanvasHistory({ ...historyRef.current, present: syncedPresent }, nextBoard);
    setNodes(nextBoard.nodes);
    setEdges(nextBoard.edges);
    setGroups(nextBoard.groups ?? []);
  }, [currentBoard]);
  const selectOnlyNode = useCallback((id: string | null) => {
    setSelectedNodeId(id);
    setSelectedNodeIds(id ? new Set([id]) : new Set());
  }, []);
  const selectNode = useCallback((id: string, additive: boolean) => {
    if (!additive) { selectOnlyNode(id); return; }
    setSelectedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      setSelectedNodeId(next.has(id) ? id : (next.values().next().value ?? null));
      return next;
    });
  }, [selectOnlyNode]);

  useEffect(() => {
    let cancelled = false;
    autoRecoveredProjectId.current = null;
    void (async () => {
      try {
        const response = await fetch(`/api/projects/${project.id}/canvas`);
        if (response.ok) {
          const payload = await response.json() as { board?: unknown };
          const parsed = parseCanvasBoard(payload.board);
          const board = parsed ? coalesceLegacyCanvasResults(parsed) : null;
          if (!cancelled && board) {
            setNodes(board.nodes); setEdges(board.edges); setGroups(board.groups ?? []); setViewport(board.viewport);
            setSelectedNodeId(null); setSelectedNodeIds(new Set()); historyRef.current = createCanvasHistory(board);
            localStorage.setItem(storageKey(project.id), JSON.stringify(board));
          }
        }
      } finally { if (!cancelled) { setServerLoaded(true); setSaveLabel("Salvo automaticamente"); } }
    })();
    return () => { cancelled = true; };
  }, [project.id]);

  useEffect(() => {
    if (!serverLoaded || drag || pan || marquee || connecting) return;
    setSaveLabel("Salvando…");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups };
      void persistBoard(board).then(() => setSaveLabel("Salvo automaticamente")).catch(() => setSaveLabel("Erro ao salvar"));
    }, 240);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [connecting, drag, edges, groups, marquee, nodes, pan, persistBoard, serverLoaded, viewport]);

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const fitCanvasToNodes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!nodes.length) { setViewport({ x: 0, y: 0, zoom: .8 }); return; }
    const minX = Math.min(...nodes.map((node) => node.x));
    const minY = Math.min(...nodes.map((node) => node.y));
    const maxX = Math.max(...nodes.map((node) => node.x + (nodeSizes[node.id]?.width ?? NODE_W)));
    const maxY = Math.max(...nodes.map((node) => node.y + (nodeSizes[node.id]?.height ?? 140)));
    const boundsWidth = Math.max(1, maxX - minX);
    const boundsHeight = Math.max(1, maxY - minY);
    const padding = 76;
    const availableWidth = Math.max(260, canvas.clientWidth - padding * 2);
    const availableHeight = Math.max(220, canvas.clientHeight - padding * 2);
    const zoom = Math.max(.25, Math.min(1.2, Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight)));
    setViewport({
      zoom,
      x: (canvas.clientWidth - boundsWidth * zoom) / 2 - minX * zoom,
      y: (canvas.clientHeight - boundsHeight * zoom) / 2 - minY * zoom,
    });
  }, [nodeSizes, nodes]);

  useEffect(() => {
    if (!serverLoaded || !nodes.length || autoRecoveredProjectId.current === project.id) return;
    autoRecoveredProjectId.current = project.id;
    const frame = window.requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const hasVisibleNode = nodes.some((node) => {
        const size = nodeSizes[node.id] ?? { width: NODE_W, height: 140 };
        const left = viewport.x + node.x * viewport.zoom;
        const top = viewport.y + node.y * viewport.zoom;
        const right = left + size.width * viewport.zoom;
        const bottom = top + size.height * viewport.zoom;
        return right > 0 && bottom > 0 && left < canvas.clientWidth && top < canvas.clientHeight;
      });
      if (!hasVisibleNode) fitCanvasToNodes();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fitCanvasToNodes, nodeSizes, nodes, project.id, serverLoaded, viewport]);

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
        const currentKeys = Object.keys(current); const nextKeys = Object.keys(next);
        if (currentKeys.length === nextKeys.length && nextKeys.every((id) => current[id]?.width === next[id].width && current[id]?.height === next[id].height)) return current;
        return next;
      });
    };
    const observer = new ResizeObserver(measure);
    for (const element of world.querySelectorAll<HTMLElement>("[data-canvas-node-id]")) observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [nodes.length]);

  const assetForRoles = useCallback((nodeId: string, roles: CanvasEdgeRole[]) => {
    const edge = edges.find((item) => item.target === nodeId && roles.includes(item.role));
    return edge ? nodeMap.get(edge.source)?.assetId : undefined;
  }, [edges, nodeMap]);
  const hasRole = useCallback((nodeId: string, role: CanvasEdgeRole) => edges.some((edge) => edge.target === nodeId && edge.role === role), [edges]);
  const batchCountFor = useCallback((nodeId: string) => {
    let total = 0;
    for (const edge of edges) if (edge.target === nodeId && edge.role === "batch") {
      const source = nodeMap.get(edge.source);
      total += source?.referenceItems?.length ?? source?.resultItems?.length ?? 0;
    }
    return total;
  }, [edges, nodeMap]);

  const runImageGeneration = useCallback(async (nodeId: string) => {
    if (runningGenerationNodeIds.has(nodeId)) return;
    const node = nodeMap.get(nodeId); if (!node) return;
    const resuming = isGenerationPending(node);
    markGenerationRunning(nodeId, true);
    updateNode(nodeId, { runStatus: "pending", progress: undefined, stage: resuming ? "Retomando geração" : "Preparando" });
    setSaveLabel(resuming ? "Retomando geração…" : "Gerando…");
    try {
      const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups };
      const outcome = await executeCanvasImageGeneration({ projectId: project.id, sourceNodeId: nodeId, board, onStatus: (status) => updateNode(nodeId, nodePatchForGenerationStatus(status)) });
      applyServerBoard(withCompletedSource(outcome.board, nodeId, outcome.job.id));
      setSaveLabel("Salvo automaticamente");
      notify("Imagem gerada no próprio bloco");
    } catch (error) {
      const failureStage = generationFailureStage(error);
      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: failureStage });
      setSaveLabel("Erro na geração");
      notify(failureStage);
    } finally { markGenerationRunning(nodeId, false); }
  }, [applyServerBoard, edges, groups, markGenerationRunning, nodeMap, nodes, notify, project.id, runningGenerationNodeIds, updateNode, viewport]);

  const runImageAnimation = useCallback(async (nodeId: string) => {
    if (runningGenerationNodeIds.has(nodeId)) return;
    const node = nodeMap.get(nodeId); if (!node) return;
    const sourceAssetId = assetForRoles(nodeId, ["anchor", "source"]);
    if (!sourceAssetId) { notify("Conecte uma imagem ao bloco Animar."); return; }
    const config = node.imageAnimationConfig ?? DEFAULT_IMAGE_ANIMATION_CONFIG;
    const resuming = isGenerationPending(node);
    markGenerationRunning(nodeId, true);
    updateNode(nodeId, { runStatus: "pending", progress: undefined, stage: resuming ? "Retomando geração" : "Preparando" });
    setSaveLabel(resuming ? "Retomando animação…" : "Gerando animação…");
    try {
      const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups };
      const outcome = await executeCanvasImageAnimation({ projectId: project.id, sourceNodeId: nodeId, board, config, onStatus: (status) => updateNode(nodeId, nodePatchForGenerationStatus(status)) });
      applyServerBoard(withCompletedSource(outcome.board, nodeId, outcome.job.id)); setSaveLabel("Salvo automaticamente"); notify("Animação concluída no próprio bloco");
    } catch (error) {
      const failureStage = generationFailureStage(error);
      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: failureStage });
      setSaveLabel("Erro na animação"); notify(failureStage);
    } finally { markGenerationRunning(nodeId, false); }
  }, [applyServerBoard, assetForRoles, edges, groups, markGenerationRunning, nodeMap, nodes, notify, project.id, runningGenerationNodeIds, updateNode, viewport]);

  const runMotionTransfer = useCallback(async (nodeId: string) => {
    if (runningGenerationNodeIds.has(nodeId)) return;
    const node = nodeMap.get(nodeId); if (!node) return;
    const sourceAssetId = assetForRoles(nodeId, ["source"]);
    if (!sourceAssetId) { notify("Conecte o vídeo de movimento ao bloco Replicar."); return; }
    if (!hasRole(nodeId, "anchor")) { notify("Conecte uma imagem da MAJU como Âncora."); return; }
    const config = node.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG;
    const sourceNode = nodes.find((candidate) => candidate.assetId === sourceAssetId);
    const durationText = sourceNode?.stage?.match(/(\d+(?:\.\d+)?)s/)?.[1];
    const duration = sourceNode?.videoDurationSeconds ?? (durationText ? Number(durationText) : null);
    const maxSeconds = config.characterOrientation === "image" ? 10 : 30;
    if (duration != null && duration > maxSeconds) { notify(`Este modo aceita no máximo ${maxSeconds}s. Use um vídeo menor ou altere a orientação.`); return; }
    const resuming = isGenerationPending(node);
    markGenerationRunning(nodeId, true);
    updateNode(nodeId, { runStatus: "pending", progress: undefined, stage: resuming ? "Retomando geração" : "Preparando" });
    setSaveLabel(resuming ? "Retomando vídeo…" : "Gerando vídeo…");
    try {
      const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups };
      const outcome = await executeCanvasVideoReplication({ projectId: project.id, sourceNodeId: nodeId, board, onStatus: (status) => updateNode(nodeId, nodePatchForGenerationStatus(status)) });
      applyServerBoard(withCompletedSource(outcome.board, nodeId, outcome.job.id)); setSaveLabel("Salvo automaticamente"); notify("Motion Transfer concluído no próprio bloco");
    } catch (error) {
      const failureStage = generationFailureStage(error);
      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: failureStage });
      setSaveLabel("Erro no vídeo"); notify(failureStage);
    } finally { markGenerationRunning(nodeId, false); }
  }, [applyServerBoard, assetForRoles, edges, groups, hasRole, markGenerationRunning, nodeMap, nodes, notify, project.id, runningGenerationNodeIds, updateNode, viewport]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return { x: 0, y: 0 };
    return { x: (clientX - rect.left - viewport.x) / viewport.zoom, y: (clientY - rect.top - viewport.y) / viewport.zoom };
  }, [viewport]);
  const addNodeAt = useCallback((kind: CanvasNodeKind, x: number, y: number) => {
    setNodes((current) => [...current, makeNode(kind, x, y)]);
    setPaletteOpen(false);
  }, []);
  const addNode = useCallback((kind: CanvasNodeKind) => {
    const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return;
    const center = screenToWorld(rect.left + rect.width * .52, rect.top + rect.height * .46);
    addNodeAt(kind, center.x - NODE_W / 2, center.y - 55);
  }, [addNodeAt, screenToWorld]);
  const addResultTarget = useCallback((source: CanvasNode, kind: "image" | "video_animate" | "video_replicate", mode: "reference" | "variation" | "animate" | "motion") => {
    if (!source.assetId || !source.assetUrl) { notify("Resultado sem arquivo disponível."); return; }
    const offsetY = mode === "variation" ? 90 : mode === "animate" ? 180 : mode === "motion" ? 270 : 0;
    const target = makeNode(kind, source.x + 300, source.y + offsetY);
    if (kind === "image") {
      target.imageGenerationConfig = source.imageGenerationConfig ? { ...source.imageGenerationConfig } : { ...DEFAULT_IMAGE_GENERATION_CONFIG };
      if (mode === "variation") {
        target.text = "Crie uma variação desta imagem mantendo a identidade e a coerência visual. Ajuste somente o que eu descrever abaixo.";
        target.composition = "preserve"; target.clothes = "preserve"; target.scene = "preserve";
      }
    }
    const role: CanvasEdgeRole = kind === "video_replicate" ? "source" : kind === "video_animate" ? "anchor" : "reference";
    const nextEdges: CanvasEdge[] = [{ id: crypto.randomUUID(), source: source.id, target: target.id, role }];
    const originId = edges.find((edge) => edge.target === source.id && edge.role === "result")?.source;
    const identitySourceId = originId ? edges.find((edge) => edge.target === originId && edge.role === "identity")?.source : undefined;
    if (identitySourceId && kind === "image") nextEdges.push({ id: crypto.randomUUID(), source: identitySourceId, target: target.id, role: "identity" });
    setNodes((current) => [...current, target]); setEdges((current) => [...current, ...nextEdges]);
    selectOnlyNode(target.id); setSelectedEdgeId(null); setPaletteOpen(false);
    notify(mode === "variation" ? "Variação preparada. Revise e clique em Gerar imagem." : mode === "animate" ? "Imagem conectada ao bloco de animação." : mode === "motion" ? "Vídeo conectado como movimento. Agora conecte a imagem Âncora." : "Mídia conectada como referência.");
  }, [edges, notify, selectOnlyNode]);
  const downloadResult = useCallback((node: CanvasNode) => {
    if (!node.assetUrl) { notify("Resultado sem arquivo disponível."); return; }
    const extension = node.kind === "result_video" || node.assetMediaKind === "video" ? "mp4" : "png";
    const link = document.createElement("a"); link.href = node.assetUrl; link.download = `maju-resultado-${node.id}.${extension}`;
    document.body.appendChild(link); link.click(); link.remove();
  }, [notify]);
  const deleteEdge = useCallback((id: string) => {
    const board = currentBoard();
    commitGraph({ ...board, edges: board.edges.filter((edge) => edge.id !== id) });
    setSelectedEdgeId((current) => current === id ? null : current);
    setEdgeMenu((current) => current?.edgeId === id ? null : current);
  }, [commitGraph, currentBoard]);
  const deleteSelectedNodes = useCallback((ids: Iterable<string>) => {
    const chosen = [...ids];
    if (!chosen.length) return;
    const board = deleteCanvasSelection(currentBoard(), chosen);
    commitGraph(board);
    setSelectedNodeIds(new Set()); setSelectedNodeId(null); setSelectedEdgeId(null); setNodeMenu(null);
  }, [commitGraph, currentBoard]);
  const duplicateSelectedNodes = useCallback((ids: Iterable<string>) => {
    const chosen = [...ids];
    if (!chosen.length) return;
    const payload = copyCanvasSelection(currentBoard(), chosen);
    const duplicated = pasteCanvasSelection(currentBoard(), payload, () => crypto.randomUUID(), 28);
    commitGraph(duplicated.board);
    setSelectedNodeIds(new Set(duplicated.pastedNodeIds));
    setSelectedNodeId(duplicated.pastedNodeIds[0] ?? null);
    setSelectedEdgeId(null);
  }, [commitGraph, currentBoard]);
  const groupSelection = useCallback(() => {
    if (selectedNodeIds.size < 2) return;
    const grouped = createCanvasGroup(currentBoard(), selectedNodeIds, crypto.randomUUID(), "Grupo");
    commitGraph(grouped);
    notify(`${selectedNodeIds.size} blocos agrupados`);
  }, [commitGraph, currentBoard, notify, selectedNodeIds]);
  const renameGroup = useCallback((group: CanvasGroup) => {
    const name = window.prompt("Nome do grupo", group.name);
    if (!name?.trim()) return;
    commitGraph(renameCanvasGroup(currentBoard(), group.id, name));
    notify("Grupo renomeado");
  }, [commitGraph, currentBoard, notify]);
  const ungroup = useCallback((groupId: string) => {
    commitGraph(ungroupCanvasGroup(currentBoard(), groupId));
    notify("Grupo desfeito");
  }, [commitGraph, currentBoard, notify]);
  const addSelectionToGroup = useCallback(() => {
    if (!selectedGroupId) return;
    const group = groups.find((item) => item.id === selectedGroupId);
    if (!group) return;
    const chosen = [...selectedNodeIds].filter((id) => !group.nodeIds.includes(id));
    if (!chosen.length) { notify("Selecione também blocos fora do grupo"); return; }
    commitGraph(addNodesToCanvasGroup(currentBoard(), selectedGroupId, chosen));
    notify(`${chosen.length} bloco(s) adicionados ao grupo`);
  }, [commitGraph, currentBoard, groups, notify, selectedGroupId, selectedNodeIds]);
  const removeSelectionFromGroup = useCallback(() => {
    if (!selectedGroupId) return;
    const group = groups.find((item) => item.id === selectedGroupId);
    if (!group) return;
    const chosen = [...group.nodeIds].filter((id) => !selectedNodeIds.has(id));
    if (!chosen.length) { notify("Ctrl/Cmd+clique nos membros que quer retirar"); return; }
    commitGraph(removeNodesFromCanvasGroup(currentBoard(), selectedGroupId, chosen));
    setSelectedGroupId(null);
    notify(`${chosen.length} bloco(s) removidos do grupo`);
  }, [commitGraph, currentBoard, groups, notify, selectedGroupId, selectedNodeIds]);
  const toggleSelectedGroupCollapsed = useCallback(() => {
    if (!selectedGroupId) return;
    const group = groups.find((item) => item.id === selectedGroupId);
    if (!group) return;
    commitGraph(setCanvasGroupCollapsed(currentBoard(), selectedGroupId, !group.collapsed));
  }, [commitGraph, currentBoard, groups, selectedGroupId]);
  const organizeSelection = useCallback((action: CanvasOrganizeAction) => {
    if (selectedNodeIds.size < 2) return;
    if (action.startsWith("distribute-") && selectedNodeIds.size < 3) { notify("Selecione pelo menos 3 blocos para distribuir"); return; }
    const board = currentBoard();
    const organized = organizeCanvasSelection(board, selectedNodeIds, nodeSizes, action);
    if (organized === board) return;
    commitGraph(organized);
    notify(action.startsWith("distribute-") ? "Blocos distribuídos" : "Blocos alinhados");
  }, [commitGraph, currentBoard, nodeSizes, notify, selectedNodeIds]);
  const autoArrange = useCallback(() => {
    if (nodes.length < 2) { notify("Adicione pelo menos 2 blocos para organizar"); return; }
    const chosen = selectedNodeIds.size > 1 ? selectedNodeIds : undefined;
    const board = currentBoard();
    const arranged = autoArrangeCanvasFlow(board, nodeSizes, chosen);
    if (arranged === board) return;
    commitGraph(arranged);
    notify(chosen ? `${selectedNodeIds.size} blocos organizados` : "Canvas organizado automaticamente");
  }, [commitGraph, currentBoard, nodeSizes, nodes.length, notify, selectedNodeIds]);
  const nudgeSelection = useCallback((dx: number, dy: number) => {
    const chosen = selectedNodeIds.size ? selectedNodeIds : selectedNodeId ? new Set([selectedNodeId]) : new Set<string>();
    if (!chosen.size) return;
    const board = currentBoard();
    commitGraph(nudgeCanvasSelection(board, chosen, dx, dy));
  }, [commitGraph, currentBoard, selectedNodeId, selectedNodeIds]);
  const undoGraph = useCallback(() => {
    const next = undoCanvasHistory(historyRef.current);
    if (next === historyRef.current) { notify("Nada para desfazer"); return; }
    historyRef.current = next;
    const board = applyCanvasHistory(currentBoard(), next);
    setNodes(board.nodes); setEdges(board.edges); setGroups(board.groups ?? []); setSelectedNodeId(null); setSelectedNodeIds(new Set()); setSelectedEdgeId(null);
    notify("Desfeito");
  }, [currentBoard, notify]);
  const redoGraph = useCallback(() => {
    const next = redoCanvasHistory(historyRef.current);
    if (next === historyRef.current) { notify("Nada para refazer"); return; }
    historyRef.current = next;
    const board = applyCanvasHistory(currentBoard(), next);
    setNodes(board.nodes); setEdges(board.edges); setGroups(board.groups ?? []); setSelectedNodeId(null); setSelectedNodeIds(new Set()); setSelectedEdgeId(null);
    notify("Refeito");
  }, [currentBoard, notify]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && (connecting || marquee)) {
        event.preventDefault();
        setConnecting(null);
        setMarquee(null);
        return;
      }

      const activeElement = document.activeElement as HTMLElement | null;
      if (activeElement && (activeElement.tagName === "TEXTAREA" || activeElement.tagName === "INPUT" || activeElement.isContentEditable)) return;

      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const chosenIds = selectedNodeIds.size ? [...selectedNodeIds] : selectedNodeId ? [selectedNodeId] : [];

      if (chosenIds.length && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        nudgeSelection(event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0, event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0);
        return;
      }
      if (modifier && key === "a") {
        event.preventDefault();
        const all = new Set(nodes.map((node) => node.id));
        setSelectedNodeIds(all); setSelectedNodeId(nodes[0]?.id ?? null); setSelectedEdgeId(null);
        notify(`${all.size} blocos selecionados`);
        return;
      }
      if (modifier && key === "g" && chosenIds.length > 1) {
        event.preventDefault(); groupSelection(); return;
      }
      if (modifier && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redoGraph(); else undoGraph();
        return;
      }
      if (modifier && key === "y") {
        event.preventDefault(); redoGraph(); return;
      }
      if (modifier && key === "c" && chosenIds.length) {
        event.preventDefault();
        clipboardRef.current = copyCanvasSelection(currentBoard(), chosenIds);
        notify(chosenIds.length === 1 ? "Bloco copiado" : `${chosenIds.length} blocos copiados`);
        return;
      }
      if (modifier && key === "v" && clipboardRef.current?.nodes.length) {
        event.preventDefault();
        const pasted = pasteCanvasSelection(currentBoard(), clipboardRef.current, () => crypto.randomUUID());
        commitGraph(pasted.board);
        setSelectedNodeIds(new Set(pasted.pastedNodeIds));
        setSelectedNodeId(pasted.pastedNodeIds[0] ?? null);
        setSelectedEdgeId(null);
        notify(pasted.pastedNodeIds.length === 1 ? "Bloco colado" : `${pasted.pastedNodeIds.length} blocos colados`);
        return;
      }
      if (modifier && key === "d" && chosenIds.length) {
        event.preventDefault();
        duplicateSelectedNodes(chosenIds);
        notify(chosenIds.length === 1 ? "Bloco duplicado" : `${chosenIds.length} blocos duplicados`);
        return;
      }

      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (selectedEdgeId) { event.preventDefault(); deleteEdge(selectedEdgeId); notify("Ligação excluída"); return; }
      if (!chosenIds.length) return;
      event.preventDefault(); deleteSelectedNodes(chosenIds); notify(chosenIds.length === 1 ? "Bloco excluído" : `${chosenIds.length} blocos excluídos`);
    };
    window.addEventListener("keydown", onKeyDown); return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitGraph, connecting, currentBoard, deleteEdge, deleteSelectedNodes, duplicateSelectedNodes, groupSelection, marquee, nodes, notify, nudgeSelection, redoGraph, selectedEdgeId, selectedNodeId, selectedNodeIds, undoGraph]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.ctrlKey && !event.metaKey) { setViewport((current) => ({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY })); return; }
      const rect = canvas.getBoundingClientRect();
      setViewport((current) => { const old = current.zoom; const zoom = Math.max(.25, Math.min(1.6, old * Math.exp(-event.deltaY * .01))); const mx = event.clientX - rect.left; const my = event.clientY - rect.top; return { zoom, x: mx - (mx - current.x) * (zoom / old), y: my - (my - current.y) * (zoom / old) }; });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false }); return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    let moveFrame = 0;
    let latestMove: PointerEvent | null = null;
    const flushMove = () => {
      moveFrame = 0;
      const event = latestMove; latestMove = null;
      if (!event) return;
      if (drag) {
        const rawDx = (event.clientX - drag.startX) / viewport.zoom;
        const rawDy = (event.clientY - drag.startY) / viewport.zoom;
        const snapped = snapCanvasDelta({ nodes, movingIds: drag.ids, origins: drag.origins, dx: rawDx, dy: rawDy, sizes: nodeSizes, disabled: event.altKey });
        setSnapGuides(snapped.guides);
        setNodes((current) => current.map((node) => {
          const origin = drag.origins[node.id];
          return origin ? { ...node, x: origin.x + snapped.dx, y: origin.y + snapped.dy } : node;
        }));
      }
      if (pan) setViewport((current) => ({ ...current, x: pan.viewX + event.clientX - pan.startX, y: pan.viewY + event.clientY - pan.startY }));
      if (marquee) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) setMarquee((current) => current ? { ...current, x: event.clientX - rect.left, y: event.clientY - rect.top } : current);
      }
      if (connecting) setConnecting((current) => current ? { ...current, x: event.clientX, y: event.clientY } : current);
    };
    const onMove = (event: PointerEvent) => {
      latestMove = event;
      if (!moveFrame) moveFrame = window.requestAnimationFrame(flushMove);
    };
    const onUp = () => {
      if (moveFrame) { window.cancelAnimationFrame(moveFrame); moveFrame = 0; latestMove = null; }
      if (drag) {
        setNodes((current) => {
          const moved = drag.ids.some((id) => {
            const origin = drag.origins[id];
            const node = current.find((candidate) => candidate.id === id);
            return !!origin && !!node && (Math.abs(node.x - origin.x) > .001 || Math.abs(node.y - origin.y) > .001);
          });
          if (moved) {
            const nextBoard: CanvasBoard = { ...drag.beforeBoard, nodes: current };
            const syncedPresent = createCanvasHistory(drag.beforeBoard).present;
            historyRef.current = pushCanvasHistory({ ...historyRef.current, present: syncedPresent }, nextBoard);
          }
          return current;
        });
      }
      if (marquee) {
        const left = Math.min(marquee.startX, marquee.x);
        const right = Math.max(marquee.startX, marquee.x);
        const top = Math.min(marquee.startY, marquee.y);
        const bottom = Math.max(marquee.startY, marquee.y);
        if (right - left >= 3 || bottom - top >= 3) {
          const worldLeft = (left - viewport.x) / viewport.zoom;
          const worldRight = (right - viewport.x) / viewport.zoom;
          const worldTop = (top - viewport.y) / viewport.zoom;
          const worldBottom = (bottom - viewport.y) / viewport.zoom;
          const inside = nodes.filter((node) => {
            const size = nodeSizes[node.id] ?? { width: NODE_W, height: 140 };
            return node.x + size.width >= worldLeft && node.x <= worldRight && node.y + size.height >= worldTop && node.y <= worldBottom;
          }).map((node) => node.id);
          setSelectedNodeIds((current) => {
            const next = marquee.additive ? new Set(current) : new Set<string>();
            inside.forEach((id) => next.add(id));
            setSelectedNodeId(inside[0] ?? (marquee.additive ? (next.values().next().value ?? null) : null));
            return next;
          });
          setSelectedEdgeId(null);
        }
      }
      setSnapGuides([]);
      setDrag(null); setPan(null); setMarquee(null);
    };
    window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp);
    return () => { if (moveFrame) window.cancelAnimationFrame(moveFrame); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
  }, [connecting, drag, marquee, nodeSizes, nodes, pan, viewport.x, viewport.y, viewport.zoom]);

  const connectTo = useCallback((targetId: string) => {
    if (!connecting) return;
    const source = nodeMap.get(connecting.sourceId); const target = nodeMap.get(targetId);
    if (!source || !target || source.id === target.id) return setConnecting(null);
    if (!canConnectCanvasNodes(source.kind, target.kind)) { notify("Essa ligação não é permitida"); return setConnecting(null); }
    if (edges.some((edge) => edge.source === source.id && edge.target === target.id)) { notify("Esses blocos já estão conectados"); return setConnecting(null); }
    const edge: CanvasEdge = { id: crypto.randomUUID(), source: source.id, target: target.id, role: defaultCanvasEdgeRole(source.kind, target.kind) };
    const board = currentBoard();
    commitGraph({ ...board, edges: [...board.edges, edge] });
    selectOnlyNode(null); setSelectedEdgeId(edge.id); setConnecting(null); notify("Ligação criada");
  }, [commitGraph, connecting, currentBoard, edges, nodeMap, notify, selectOnlyNode]);

  const edgeGeometry = useCallback((edge: CanvasEdge) => {
    const anchors = canvasEdgeAnchors({ edge, nodes, groups, sizes: nodeSizes, defaultWidth: NODE_W, defaultHeight: 120 });
    if (!anchors || anchors.internalCollapsed) return null;
    const x1 = anchors.source.x; const y1 = anchors.source.y; const x2 = anchors.target.x; const y2 = anchors.target.y;
    const routed = smoothEdgePath(x1, y1, x2, y2);
    return { x1, y1, x2, y2, collapsedSource: anchors.source.collapsedGroupId, collapsedTarget: anchors.target.collapsedGroupId, ...routed };
  }, [groups, nodeSizes, nodes]);

  const inspectorPosition = useMemo(() => {
    if (!selectedNode || selectedNodeIds.size > 1 || !["image", "video_replicate", "video_animate"].includes(selectedNode.kind)) return null;
    const canvas = canvasRef.current;
    const width = canvas?.clientWidth ?? window.innerWidth;
    const height = canvas?.clientHeight ?? Math.max(500, window.innerHeight - 54);
    const size = nodeSizes[selectedNode.id] ?? { width: NODE_W, height: 120 };
    const screenLeft = viewport.x + selectedNode.x * viewport.zoom;
    const screenTop = viewport.y + selectedNode.y * viewport.zoom;
    const screenRight = viewport.x + (selectedNode.x + size.width) * viewport.zoom;
    const rightSpace = width - screenRight - COMPOSER_GAP - 12;
    const leftSpace = screenLeft - COMPOSER_GAP - 12;
    let x = screenRight + COMPOSER_GAP;
    if (rightSpace < COMPOSER_W && leftSpace >= COMPOSER_W) x = screenLeft - COMPOSER_GAP - COMPOSER_W;
    else if (rightSpace < COMPOSER_W && leftSpace < COMPOSER_W) x = Math.max(12, Math.min(width - COMPOSER_W - 12, screenLeft + (size.width * viewport.zoom - COMPOSER_W) / 2));
    const y = Math.max(12, Math.min(screenTop, height - COMPOSER_H - 12));
    return { x, y };
  }, [nodeSizes, selectedNode, selectedNodeIds.size, viewport]);

  const mediaBarPosition = useMemo(() => {
    if (!selectedNode || selectedNodeIds.size > 1 || !selectedNode.assetId || !selectedNode.assetUrl || !["upload", "image", "video_animate", "video_replicate", "result_image", "result_video"].includes(selectedNode.kind)) return null;
    const canvas = canvasRef.current;
    const width = canvas?.clientWidth ?? window.innerWidth;
    const size = nodeSizes[selectedNode.id] ?? { width: NODE_W, height: 140 };
    const centerX = viewport.x + (selectedNode.x + size.width / 2) * viewport.zoom;
    const top = viewport.y + selectedNode.y * viewport.zoom - 8;
    return { left: Math.max(150, Math.min(width - 150, centerX)), top: Math.max(58, top) };
  }, [nodeSizes, selectedNode, selectedNodeIds.size, viewport]);

  const marqueeStyle = useMemo(() => {
    if (!marquee) return null;
    const left = Math.min(marquee.startX, marquee.x);
    const top = Math.min(marquee.startY, marquee.y);
    return {
      left,
      top,
      width: Math.abs(marquee.x - marquee.startX),
      height: Math.abs(marquee.y - marquee.startY),
    };
  }, [marquee]);

  const renderCompactSummary = (node: CanvasNode, dnaConnected: boolean, batchCount: number) => {
    const running = runningGenerationNodeIds.has(node.id);
    const pending = isGenerationPending(node);
    const failed = node.runStatus === "failed";
    if (node.kind === "image") {
      const config = node.imageGenerationConfig ?? DEFAULT_IMAGE_GENERATION_CONFIG;
      const estimated = estimatedImageCredits(config);
      const actionLabel = running ? "Gerando…" : pending ? "Retomar geração" : failed ? "Tentar novamente" : `Gerar imagem · ≈ ${estimated.toFixed(2).replace(".", ",")}`;
      return <div className="canvasCompactSummary"><div className="canvasCompactChips"><span className="canvasCompactChip">{config.model.endsWith("flare") ? "GPT 2.5 Flare" : "GPT 2.5 Sunburst"}</span><span className="canvasCompactChip">{qualityLabel(config.quality)}</span><span className="canvasCompactChip">{config.resolution}</span><span className="canvasCompactChip">{config.aspectRatio}</span>{dnaConnected && <span className="canvasCompactChip canvasDnaActive">DNA Maju ativo ✓</span>}{batchCount > 0 && <span className="canvasCompactChip">Lote · {batchCount}</span>}</div>{compactGenerationStatus(node, running)}<div className="canvasCompactActions"><button type="button" onClick={() => selectOnlyNode(node.id)}>Ajustes</button><button className="primary" type="button" disabled={running} onClick={() => void runImageGeneration(node.id)}>{actionLabel}</button></div></div>;
    }
    if (node.kind === "video_animate") {
      const config = node.imageAnimationConfig ?? DEFAULT_IMAGE_ANIMATION_CONFIG;
      const estimated = estimatedImageAnimationCredits(config);
      const actionLabel = running ? "Gerando…" : pending ? "Retomar animação" : failed ? "Tentar novamente" : `Gerar vídeo · ≈ ${estimated.toFixed(2).replace(".", ",")}`;
      return <div className="canvasCompactSummary"><div className="canvasCompactChips"><span className="canvasCompactChip">Kling 3.0 Turbo</span><span className="canvasCompactChip">{config.durationSeconds}s</span><span className="canvasCompactChip">{config.resolution}</span><span className="canvasCompactChip">{movementLabel(config.movement)}</span>{node.identity === "maju" && <span className="canvasCompactChip canvasDnaActive">DNA Maju ativo ✓</span>}</div>{compactGenerationStatus(node, running)}<div className="canvasCompactActions"><button type="button" onClick={() => selectOnlyNode(node.id)}>Ajustes</button><button className="primary" type="button" disabled={running} onClick={() => void runImageAnimation(node.id)}>{actionLabel}</button></div></div>;
    }
    if (node.kind === "video_replicate") {
      const config = node.videoGenerationConfig ?? DEFAULT_MOTION_VIDEO_CONFIG;
      const sourceAssetId = assetForRoles(node.id, ["source"]);
      const source = nodes.find((candidate) => candidate.assetId === sourceAssetId);
      const durationText = source?.stage?.match(/(\d+(?:\.\d+)?)s/)?.[1];
      const duration = source?.videoDurationSeconds ?? (durationText ? Number(durationText) : null);
      const estimated = duration && Number.isFinite(duration) ? estimatedMotionCredits(duration, config.resolution) : null;
      const actionLabel = running ? "Gerando…" : pending ? "Retomar Motion Transfer" : failed ? "Tentar novamente" : estimated ? `Replicar · ≈ ${estimated.toFixed(2).replace(".", ",")}` : "Replicar";
      return <div className="canvasCompactSummary"><div className="canvasCompactChips"><span className="canvasCompactChip">Kling 3.0 MC</span><span className="canvasCompactChip">{config.resolution}</span><span className="canvasCompactChip">{config.characterOrientation === "video" ? "Seguir vídeo" : "Seguir imagem"}</span>{dnaConnected && <span className="canvasCompactChip canvasDnaActive">DNA Maju ativo ✓</span>}</div><div className="canvasCompactPrompt">{sourceAssetId ? "Movimento ✓" : "Conecte o vídeo de movimento"} · {hasRole(node.id, "anchor") ? "Imagem ✓" : "Imagem pendente"}</div>{compactGenerationStatus(node, running)}<div className="canvasCompactActions"><button type="button" onClick={() => selectOnlyNode(node.id)}>Ajustes</button><button className="primary" type="button" disabled={running} onClick={() => void runMotionTransfer(node.id)}>{actionLabel}</button></div></div>;
    }
    return null;
  };

  return <div className="canvasPage contextualCanvas">
    <header className="canvasTopbar"><div className="canvasBrandWrap"><button className="canvasBrand" type="button" onClick={onExit}>MAJU STUDIO</button><span className="canvasProjectName">{project.name}</span></div><div className="canvasTopActions"><span className="canvasSaveState">{saveLabel}</span><button className="canvasTopButton" type="button" onClick={onTheme}>Tema</button><button className="canvasTopButton" type="button" onClick={onExit}>Voltar</button></div></header>
    <div ref={canvasRef} className={`canvasViewport ${pan ? "panning" : ""}`} onDragOver={(event) => { if (event.dataTransfer.types.includes(DRAG_NODE_MIME)) event.preventDefault(); }} onDrop={(event) => { const kind = event.dataTransfer.getData(DRAG_NODE_MIME) as CanvasNodeKind; if (!PALETTE_KINDS.includes(kind)) return; event.preventDefault(); const point = screenToWorld(event.clientX, event.clientY); addNodeAt(kind, point.x - NODE_W / 2, point.y - 40); }} onPointerDown={(event) => { if ((event.target as HTMLElement).closest(".canvasNode,.canvasGroupFrame,.canvasPalette,.canvasZoom,.canvasEmptyState,.edgeRoleButton,.canvasEdgeHit,.canvasContextInspector,.canvasMediaContextBar,.providerCreditsCard,.canvasSelectionToolbar")) return; if (connecting) { setConnecting(null); return; } const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return; setSelectedEdgeId(null); setEdgeMenu(null); setNodeMenu(null); if (event.altKey || event.button === 1) { setPan({ startX: event.clientX, startY: event.clientY, viewX: viewport.x, viewY: viewport.y }); return; } const additive = event.metaKey || event.ctrlKey || event.shiftKey; if (!additive) selectOnlyNode(null); setMarquee({ startX: event.clientX - rect.left, startY: event.clientY - rect.top, x: event.clientX - rect.left, y: event.clientY - rect.top, additive }); }}>
      <div ref={worldRef} className="canvasWorld" style={{ width: WORLD_W, height: WORLD_H, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}>
        {groups.map((group) => {
          const board = currentBoard();
          const bounds = canvasGroupBounds(group, board, nodeSizes);
          if (!bounds) return null;
          const allSelected = group.nodeIds.every((id) => selectedNodeIds.has(id));
          const collapsed = group.collapsed === true;
          const externalEdges = collapsed ? collapsedGroupExternalEdgeCount(group, edges) : null;
          return <section key={group.id} className={`canvasGroupFrame ${allSelected ? "selected" : ""} ${collapsed ? "collapsed" : ""}`} style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: collapsed ? 42 : bounds.height }} onPointerDown={(event) => { event.stopPropagation(); const ids = group.nodeIds.filter((id) => nodeMap.has(id)); setSelectedGroupId(group.id); setSelectedNodeIds((current) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return new Set([...current, ...ids]); return new Set(ids); }); setSelectedNodeId(ids[0] ?? null); setSelectedEdgeId(null); setEdgeMenu(null); setNodeMenu(null); }}>
            <div className="canvasGroupHeader" onPointerDown={(event) => { if ((event.target as HTMLElement).closest("button")) return; event.stopPropagation(); const ids = group.nodeIds.filter((id) => nodeMap.has(id)); const origins = Object.fromEntries(nodes.filter((node) => ids.includes(node.id)).map((node) => [node.id, { x: node.x, y: node.y }])); setSelectedNodeIds(new Set(ids)); setSelectedNodeId(ids[0] ?? null); setSelectedEdgeId(null); setDrag({ ids, startX: event.clientX, startY: event.clientY, origins, beforeBoard: currentBoard() }); }}>
              <strong>{group.name}</strong><span>{group.nodeIds.length} blocos{externalEdges ? ` · ${externalEdges.incoming} entrada${externalEdges.incoming === 1 ? "" : "s"} · ${externalEdges.outgoing} saída${externalEdges.outgoing === 1 ? "" : "s"}` : ""}</span><div className="canvasGroupActions"><button type="button" onClick={(event) => { event.stopPropagation(); setSelectedGroupId(group.id); commitGraph(setCanvasGroupCollapsed(currentBoard(), group.id, !group.collapsed)); }}>{group.collapsed ? "Expandir" : "Recolher"}</button><button type="button" onClick={(event) => { event.stopPropagation(); renameGroup(group); }}>Renomear</button><button type="button" onClick={(event) => { event.stopPropagation(); ungroup(group.id); setSelectedGroupId(null); }}>Desagrupar</button></div>
            </div>
          </section>;
        })}
        <svg className="canvasEdges" width={WORLD_W} height={WORLD_H}>
          {edges.map((edge) => {
            const g = edgeGeometry(edge); if (!g) return null;
            const selected = selectedEdgeId === edge.id;
            return <g key={edge.id} className={`${g.collapsedSource || g.collapsedTarget ? "canvasEdgeCollapsedGroup" : ""}`}><path d={g.path} className={`canvasEdgePath ${selected ? "selected" : ""}`} /><path d={g.path} className="canvasEdgeHit" onPointerDown={(event) => { event.stopPropagation(); selectOnlyNode(null); setSelectedEdgeId(edge.id); setEdgeMenu(null); setNodeMenu(null); }} onDoubleClick={(event) => { event.stopPropagation(); deleteEdge(edge.id); notify("Ligação excluída"); }} /><foreignObject x={g.labelX - 45} y={g.labelY - 12} width="90" height="24"><button className={`edgeRoleButton ${selected ? "selected" : ""}`} type="button" onClick={(event) => { event.stopPropagation(); selectOnlyNode(null); setSelectedEdgeId(edge.id); setNodeMenu(null); setEdgeMenu({ edgeId: edge.id, x: event.clientX, y: event.clientY }); }} onDoubleClick={(event) => { event.stopPropagation(); deleteEdge(edge.id); notify("Ligação excluída"); }}>{ROLE_LABEL[edge.role]}</button></foreignObject></g>;
          })}
          {connecting && (() => { const source = nodeMap.get(connecting.sourceId); const point = screenToWorld(connecting.x, connecting.y); if (!source) return null; const sourceSize = nodeSizes[source.id] ?? { width: NODE_W, height: 120 }; const x1 = source.x + sourceSize.width; const y1 = source.y + sourceSize.height / 2; return <path d={smoothEdgePath(x1, y1, point.x, point.y).path} className="canvasEdgePath canvasEdgeDraft" />; })()}
        </svg>
        {nodes.map((node) => {
          if (groups.some((group) => group.collapsed && group.nodeIds.includes(node.id))) return null;
          const compatible = connecting && connecting.sourceId !== node.id && canConnectCanvasNodes(nodeMap.get(connecting.sourceId)?.kind ?? "note", node.kind);
          const batchCount = node.kind === "image" ? batchCountFor(node.id) : 0;
          const dnaConnected = node.identity === "maju" || hasRole(node.id, "identity");
          const selected = selectedNodeIds.has(node.id) || selectedNodeId === node.id;
          const inlineResult = !!node.assetId && !!node.assetUrl && ["image", "video_animate", "video_replicate"].includes(node.kind);
          return <article key={node.id} data-canvas-node-id={node.id} className={`canvasNode canvasNode-${node.kind} ${inlineResult ? "hasInlineResult" : ""} ${selected ? "selected" : ""} ${compatible ? "connectable" : ""}`} style={{ left: node.x, top: node.y }} onPointerDown={(event) => { event.stopPropagation(); selectNode(node.id, event.metaKey || event.ctrlKey || event.shiftKey); setSelectedEdgeId(null); setEdgeMenu(null); if (!(event.target as HTMLElement).closest(".canvasNodeMenuButton")) setNodeMenu(null); }}>
            <button className="canvasPort canvasPortIn" type="button" aria-label="Entrada" onPointerUp={(event) => { event.stopPropagation(); connectTo(node.id); }} /><button className="canvasPort canvasPortOut" type="button" aria-label="Criar ligação" onPointerDown={(event) => { event.stopPropagation(); selectOnlyNode(node.id); setSelectedEdgeId(null); setNodeMenu(null); setConnecting({ sourceId: node.id, x: event.clientX, y: event.clientY }); }} />
            <div className="canvasNodeHeader" onPointerDown={(event) => { if ((event.target as HTMLElement).closest("button")) return; event.stopPropagation(); const ids = selectedNodeIds.has(node.id) && selectedNodeIds.size > 1 ? [...selectedNodeIds] : [node.id]; if (ids.length === 1 && !selectedNodeIds.has(node.id)) selectOnlyNode(node.id); setSelectedEdgeId(null); setEdgeMenu(null); setNodeMenu(null); const origins = Object.fromEntries(nodes.filter((candidate) => ids.includes(candidate.id)).map((candidate) => [candidate.id, { x: candidate.x, y: candidate.y }])); setDrag({ ids, startX: event.clientX, startY: event.clientY, origins, beforeBoard: currentBoard() }); }}><div className="canvasNodeHeading"><span className="canvasNodeIcon" /><div><strong>{displayNodeTitle(node)}</strong><span>{NODE_LABEL[node.kind]}</span></div></div><button className="canvasNodeMenuButton" type="button" aria-label="Ações do bloco" aria-haspopup="menu" aria-expanded={nodeMenu?.nodeId === node.id} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); selectOnlyNode(node.id); setSelectedEdgeId(null); setEdgeMenu(null); setNodeMenu((current) => current?.nodeId === node.id ? null : { nodeId: node.id, x: event.clientX, y: event.clientY }); }}>•••</button></div>
            {renderCompactSummary(node, dnaConnected, batchCount)}
            <div className="canvasNodeBody">
              {node.kind === "text" && <textarea className="canvasTextarea" placeholder="Descreva aqui o que você quer criar..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} />}
              {node.kind === "note" && <textarea className="canvasTextarea canvasNote" placeholder="Nova nota..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} />}
              {node.kind === "upload" && <CanvasUploadControl projectId={project.id} node={node} onChange={(patch) => updateNode(node.id, patch)} onNotify={notify} />}
              {node.kind === "reference_batch" && <CanvasBatchUploadControl projectId={project.id} node={node} onChange={(patch) => updateNode(node.id, patch)} onNotify={notify} />}
              {node.kind === "dna" && <CanvasDnaPreview />}
              {node.kind === "image" && node.assetUrl && <><img className="canvasMediaPreview result" src={node.assetUrl} alt="Resultado gerado" />{node.imageGenerationConfig && <div className="canvasVideoCost"><strong>{node.imageGenerationConfig.model === "gpt-image-2.5-flare" ? "GPT Image 2.5 Flare" : "GPT Image 2.5 Sunburst"} · {qualityLabel(node.imageGenerationConfig.quality)} · {node.imageGenerationConfig.resolution} · {node.imageGenerationConfig.aspectRatio}</strong><span>Estimado: {node.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {node.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span></div>}<div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => addResultTarget(node, "image", "reference")}>Referência</button><button className="canvasActionButton" type="button" onClick={() => addResultTarget(node, "image", "variation")}>Variação</button><button className="canvasActionButton" type="button" onClick={() => addResultTarget(node, "video_animate", "animate")}>Animar</button><button className="canvasActionButton" type="button" onClick={() => downloadResult(node)}>Baixar</button></div></>}
              {(node.kind === "video_animate" || node.kind === "video_replicate") && node.assetUrl && <><video className="canvasMediaPreview" src={node.assetUrl} controls preload="metadata" /><div className="canvasVideoCost"><strong>{node.kind === "video_animate" ? "Kling 3.0 Turbo" : ("Kling 3.0 Motion Control · " + (node.videoGenerationConfig?.resolution ?? "720p"))}</strong><span>Estimado: {node.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {node.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span></div><div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => downloadResult(node)}>Baixar vídeo</button></div></>}
              {node.kind === "result_image" && <><img className="canvasMediaPreview result" src={node.assetUrl} alt="Resultado gerado" />{node.imageGenerationConfig && <div className="canvasVideoCost"><strong>{node.imageGenerationConfig.model === "gpt-image-2.5-flare" ? "GPT Image 2.5 Flare" : "GPT Image 2.5 Sunburst"} · {qualityLabel(node.imageGenerationConfig.quality)} · {node.imageGenerationConfig.resolution} · {node.imageGenerationConfig.aspectRatio}</strong><span>Estimado: {node.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {node.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span></div>}<div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => addResultTarget(node, "image", "reference")}>Referência</button><button className="canvasActionButton" type="button" onClick={() => addResultTarget(node, "image", "variation")}>Variação</button><button className="canvasActionButton" type="button" onClick={() => addResultTarget(node, "video_animate", "animate")}>Animar</button><button className="canvasActionButton" type="button" onClick={() => downloadResult(node)}>Baixar</button></div></>}
              {node.kind === "result_batch" && <><div className="canvasResultGrid">{(node.resultItems ?? []).map((item) => <img key={item.id} src={item.assetUrl} alt={item.name ?? "Resultado"} />)}</div><div className="canvasStatus"><i /> {(node.resultItems ?? []).length} resultados agrupados</div></>}
              {node.kind === "result_video" && <>{node.assetUrl ? <video className="canvasMediaPreview" src={node.assetUrl} controls preload="metadata" /> : <div className="canvasMediaEmpty video">Vídeo indisponível</div>}<div className="canvasVideoCost"><strong>{node.title === "Resultado animação" ? node.stage ?? "Kling 3.0 Turbo · imagem → vídeo" : `Kling 3.0 Motion Control · ${node.videoGenerationConfig?.resolution ?? "720p"}`}</strong><span>Estimado: {node.estimatedCredits?.toFixed(2).replace(".", ",") ?? "—"} · Real: {node.actualCredits?.toFixed(2).replace(".", ",") ?? "—"}</span></div><div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => downloadResult(node)}>Baixar vídeo</button></div></>}
            </div>
          </article>;
        })}
      </div>
      {snapGuides.map((guide, index) => guide.axis === "x" ? <div key={`x-${guide.position}-${index}`} aria-hidden="true" className="canvasSnapGuide canvasSnapGuideX" style={{ position: "absolute", pointerEvents: "none", zIndex: 17, left: viewport.x + guide.position * viewport.zoom, top: viewport.y + guide.from * viewport.zoom, width: 1, height: Math.max(1, (guide.to - guide.from) * viewport.zoom), background: "currentColor", opacity: .42 }} /> : <div key={`y-${guide.position}-${index}`} aria-hidden="true" className="canvasSnapGuide canvasSnapGuideY" style={{ position: "absolute", pointerEvents: "none", zIndex: 17, left: viewport.x + guide.from * viewport.zoom, top: viewport.y + guide.position * viewport.zoom, width: Math.max(1, (guide.to - guide.from) * viewport.zoom), height: 1, background: "currentColor", opacity: .42 }} />)}
      {marqueeStyle && <div aria-hidden="true" className="canvasMarquee" style={{ position: "absolute", pointerEvents: "none", zIndex: 18, border: "1px solid currentColor", background: "color-mix(in srgb, currentColor 8%, transparent)", borderRadius: 4, ...marqueeStyle }} />}
      {selectedNode && selectedNodeIds.size <= 1 && mediaBarPosition && <CanvasMediaContextBar node={selectedNode} left={mediaBarPosition.left} top={mediaBarPosition.top} onAction={(action) => {
        if (action === "reference") addResultTarget(selectedNode, "image", "reference");
        else if (action === "variation") addResultTarget(selectedNode, "image", "variation");
        else if (action === "animate") addResultTarget(selectedNode, "video_animate", "animate");
        else addResultTarget(selectedNode, "video_replicate", "motion");
      }} />}
      {serverLoaded && nodes.length === 0 && <div className="canvasEmptyState" onPointerDown={(event) => event.stopPropagation()}><strong>Comece pelo que você quer criar</strong><span>Adicione uma mídia existente ou abra um bloco de geração. O Canvas continua livre para você organizar depois.</span><div className="canvasEmptyActions"><button type="button" onClick={() => addNode("upload")}>Adicionar mídia</button><button className="primary" type="button" onClick={() => addNode("image")}>Adicionar imagem</button></div></div>}
      <aside className={`canvasPalette ${paletteOpen ? "open" : ""}`} onMouseEnter={() => setPaletteOpen(true)} onMouseLeave={() => setPaletteOpen(false)}><button className="canvasPaletteTrigger" type="button" onClick={() => setPaletteOpen((current) => !current)} aria-label="Abrir blocos">＋</button><div className="canvasPaletteContent"><div className="canvasPaletteTitle">ADICIONAR AO CANVAS</div><div className="canvasPaletteGrid">{PALETTE_KINDS.map((kind) => <button key={kind} draggable type="button" onDragStart={(event) => { event.dataTransfer.effectAllowed = "copy"; event.dataTransfer.setData(DRAG_NODE_MIME, kind); }} onClick={() => addNode(kind)}><strong>{NODE_LABEL[kind]}</strong><span>{paletteDescription(kind)}</span></button>)}</div></div></aside>
      <div className="canvasZoom"><button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: Math.max(.25, current.zoom - .1) }))}>−</button><span>{Math.round(viewport.zoom * 100)}%</span><button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: Math.min(1.6, current.zoom + .1) }))}>＋</button><button type="button" className="fit" onClick={fitCanvasToNodes}>Ajustar</button><button type="button" className="fit" onClick={autoArrange}>Organizar</button></div>
      <ProviderCreditsCard />
      {selectedNode && selectedNodeIds.size <= 1 && inspectorPosition && <CanvasContextInspector projectId={project.id} node={selectedNode} board={{ version: 2, viewport, nodes, edges, groups }} x={inspectorPosition.x} y={inspectorPosition.y} batchCount={selectedNode.kind === "image" ? batchCountFor(selectedNode.id) : 0} sourceAssetId={selectedNode.kind === "video_replicate" ? assetForRoles(selectedNode.id, ["source"]) : selectedNode.kind === "video_animate" ? assetForRoles(selectedNode.id, ["anchor", "source"]) : undefined} anchorConnected={selectedNode.kind === "video_replicate" && hasRole(selectedNode.id, "anchor")} dnaConnected={hasRole(selectedNode.id, "identity")} running={runningGenerationNodeIds.has(selectedNode.id)} onChange={(patch) => updateNode(selectedNode.id, patch)} onRunImage={() => void runImageGeneration(selectedNode.id)} onRunAnimation={() => void runImageAnimation(selectedNode.id)} onRunMotion={() => void runMotionTransfer(selectedNode.id)} onBoard={applyServerBoard} onSaveLabel={setSaveLabel} onNotify={notify} onClose={() => selectOnlyNode(null)} />}
    </div>
    {edgeMenu && (() => { const edge = edges.find((item) => item.id === edgeMenu.edgeId); const target = edge ? nodeMap.get(edge.target) : null; if (!edge || !target) return null; return <div className="canvasEdgeMenu" style={{ left: Math.min(edgeMenu.x, window.innerWidth - 210), top: Math.min(edgeMenu.y, window.innerHeight - 300) }}>{canvasRolesForTarget(target.kind).map((role) => <button key={role} className={edge.role === role ? "active" : ""} type="button" onClick={() => { const board = currentBoard(); commitGraph({ ...board, edges: board.edges.map((item) => item.id === edge.id ? { ...item, role } : item) }); setEdgeMenu(null); }}>{ROLE_LABEL[role]}</button>)}<button className="danger" type="button" onClick={() => { deleteEdge(edge.id); notify("Ligação excluída"); }}>Remover ligação</button></div>; })()}
    {nodeMenu && (() => { const node = nodeMap.get(nodeMenu.nodeId); if (!node) return null; return <div className="canvasNodeMenu" role="menu" style={{ left: Math.min(nodeMenu.x, window.innerWidth - 180), top: Math.min(nodeMenu.y + 8, window.innerHeight - 110) }}><button type="button" role="menuitem" onClick={() => { duplicateSelectedNodes([node.id]); setNodeMenu(null); notify("Bloco duplicado"); }}>Duplicar bloco</button><button className="danger" type="button" role="menuitem" onClick={() => { deleteSelectedNodes([node.id]); setNodeMenu(null); notify("Bloco excluído"); }}>Excluir bloco</button></div>; })()}
    {selectedNodeIds.size > 1 && !connecting && !marquee && <div className="canvasSelectionToolbar" onPointerDown={(event) => event.stopPropagation()} style={{ position: "fixed", left: "50%", bottom: 48, transform: "translateX(-50%)", zIndex: 45, display: "flex", alignItems: "center", gap: 4, padding: 6, border: "1px solid color-mix(in srgb, currentColor 16%, transparent)", borderRadius: 12, background: "color-mix(in srgb, Canvas 94%, transparent)", boxShadow: "0 12px 34px rgba(0,0,0,.14)", backdropFilter: "blur(14px)", maxWidth: "calc(100vw - 28px)", overflowX: "auto" }}><span style={{ fontSize: 11, opacity: .66, padding: "0 6px", whiteSpace: "nowrap" }}>{selectedNodeIds.size} selecionados</span><button type="button" onClick={groupSelection} style={{ border: 0, borderRadius: 8, padding: "7px 9px", background: "color-mix(in srgb, currentColor 12%, transparent)", color: "inherit", font: "inherit", fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}>Agrupar</button><button type="button" onClick={autoArrange} style={{ border: 0, borderRadius: 8, padding: "7px 9px", background: "color-mix(in srgb, currentColor 10%, transparent)", color: "inherit", font: "inherit", fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}>Organizar auto</button>{([
      ["align-left", "Esq"], ["align-center-x", "Centro"], ["align-right", "Dir"], ["align-top", "Topo"], ["align-center-y", "Meio"], ["align-bottom", "Base"], ["distribute-horizontal", "Distribuir ↔"], ["distribute-vertical", "Distribuir ↕"],
    ] as [CanvasOrganizeAction, string][]).map(([action, label]) => <button key={action} type="button" disabled={action.startsWith("distribute-") && selectedNodeIds.size < 3} onClick={() => organizeSelection(action)} style={{ border: 0, borderRadius: 8, padding: "7px 9px", background: "color-mix(in srgb, currentColor 7%, transparent)", color: "inherit", font: "inherit", fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}>{label}</button>)}</div>}
    {selectedNodeIds.size > 1 && !connecting && !marquee && <div className="canvasConnectionHint">{selectedNodeIds.size} blocos selecionados · ⌘/Ctrl+G agrupa · snap ativo · Alt ao arrastar desliga o snap · setas movem 1px · Shift+setas movem 10px · ⌘/Ctrl+Z desfazer</div>}
    {selectedGroupId && !connecting && !marquee && <div className="canvasGroupToolbar" onPointerDown={(event) => event.stopPropagation()}><button type="button" onClick={toggleSelectedGroupCollapsed}>{groups.find((group) => group.id === selectedGroupId)?.collapsed ? "Expandir grupo" : "Recolher grupo"}</button><button type="button" onClick={addSelectionToGroup}>Adicionar seleção</button><button type="button" onClick={removeSelectionFromGroup}>Remover desmarcados</button></div>}
    {marquee && <div className="canvasConnectionHint">Arraste para selecionar blocos · Shift/Cmd/Ctrl soma à seleção · Alt+arraste move o Canvas · Esc cancela.</div>}
    {connecting && <div className="canvasConnectionHint">Solte na entrada de um bloco compatível · Esc ou clique no vazio para cancelar.</div>}{toast && <div className="canvasToast">{toast}</div>}
  </div>;
}
