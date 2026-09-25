import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "../shared/projects";
import type { ImageGenerationJob } from "../shared/generation";
import {
  EMPTY_CANVAS_BOARD,
  canConnectCanvasNodes,
  canvasRolesForTarget,
  defaultCanvasEdgeRole,
  type CanvasBoard,
  type CanvasEdge,
  type CanvasEdgeRole,
  type CanvasNode,
  type CanvasNodeKind,
} from "../shared/canvas";
import "./canvas.css";

type Theme = "light" | "dark";

type Props = {
  project: Project;
  theme: Theme;
  onTheme: () => void;
  onExit: () => void;
};

type DragState = { id: string; startX: number; startY: number; nodeX: number; nodeY: number } | null;
type PanState = { startX: number; startY: number; viewX: number; viewY: number } | null;
type ConnectionState = { sourceId: string; x: number; y: number } | null;
type EdgeMenuState = { edgeId: string; x: number; y: number } | null;

const WORLD_W = 7000;
const WORLD_H = 5000;
const NODE_W = 286;

const NODE_HEIGHT: Record<CanvasNodeKind, number> = {
  text: 198,
  image: 520,
  video: 300,
  upload: 280,
  dna: 300,
  result_image: 300,
  result_video: 300,
  note: 200,
};

const NODE_LABEL: Record<CanvasNodeKind, string> = {
  text: "Texto",
  image: "Imagem",
  video: "Vídeo",
  upload: "Upload",
  dna: "DNA MAJU",
  result_image: "Resultado imagem",
  result_video: "Resultado vídeo",
  note: "Nota",
};

const ROLE_LABEL: Record<CanvasEdgeRole, string> = {
  prompt: "Prompt",
  reference: "Referência",
  composition: "Composição",
  clothes: "Roupa",
  scene: "Cenário",
  face: "Rosto",
  body: "Corpo",
  identity: "Identidade",
  source: "Fonte",
  anchor: "Âncora",
  frame: "Frame",
  result: "Resultado",
};

function makeNode(kind: CanvasNodeKind, x: number, y: number): CanvasNode {
  return {
    id: crypto.randomUUID(),
    kind,
    x,
    y,
    title: NODE_LABEL[kind],
    text: kind === "text" ? "Descreva aqui o que você quer criar..." : "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
  };
}

function storageKey(projectId: string) {
  return `majustudio-canvas:${projectId}`;
}

function loadBoard(projectId: string): CanvasBoard {
  const raw = localStorage.getItem(storageKey(projectId));
  if (!raw) return structuredClone(EMPTY_CANVAS_BOARD);
  try {
    const parsed = JSON.parse(raw) as CanvasBoard;
    if (parsed?.version !== 1 || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return structuredClone(EMPTY_CANVAS_BOARD);
    }
    return parsed;
  } catch {
    return structuredClone(EMPTY_CANVAS_BOARD);
  }
}

function StudioSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = options.find((option) => option.value === value)?.label ?? value;
  return (
    <div className={`canvasSelect ${open ? "open" : ""}`}>
      <button className="canvasSelectButton" type="button" onClick={() => setOpen((current) => !current)}>
        <span>{label}</span><span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="canvasSelectMenu">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className={option.value === value ? "active" : ""}
              onClick={() => { onChange(option.value); setOpen(false); }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CanvasPage({ project, theme, onTheme, onExit }: Props) {
  const initial = useRef(loadBoard(project.id));
  const [nodes, setNodes] = useState<CanvasNode[]>(initial.current.nodes);
  const [edges, setEdges] = useState<CanvasEdge[]>(initial.current.edges);
  const [viewport, setViewport] = useState(initial.current.viewport);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  const [pan, setPan] = useState<PanState>(null);
  const [connecting, setConnecting] = useState<ConnectionState>(null);
  const [edgeMenu, setEdgeMenu] = useState<EdgeMenuState>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState("Carregando…");
  const [toast, setToast] = useState("");
  const [serverLoaded, setServerLoaded] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);
  const pollTimers = useRef<Set<number>>(new Set());
  const trackedGenerations = useRef<Set<string>>(new Set());

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 1800);
  }, []);

  const persistBoard = useCallback(async (board: CanvasBoard) => {
    localStorage.setItem(storageKey(project.id), JSON.stringify(board));
    const response = await fetch(`/api/projects/${project.id}/canvas`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ board }),
    });
    if (!response.ok) throw new Error("canvas_save_failed");
  }, [project.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/projects/${project.id}/canvas`);
        if (response.ok) {
          const data = await response.json() as { board?: CanvasBoard | null };
          if (!cancelled && data.board?.version === 1) {
            setNodes(data.board.nodes);
            setEdges(data.board.edges);
            setViewport(data.board.viewport);
            localStorage.setItem(storageKey(project.id), JSON.stringify(data.board));
          }
        }
      } finally {
        if (!cancelled) {
          setServerLoaded(true);
          setSaveLabel("Salvo automaticamente");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [project.id]);

  useEffect(() => {
    if (!serverLoaded) return;
    setSaveLabel("Salvando…");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const board: CanvasBoard = { version: 1, viewport, nodes, edges };
      void persistBoard(board)
        .then(() => setSaveLabel("Salvo automaticamente"))
        .catch(() => setSaveLabel("Erro ao salvar"));
    }, 240);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [edges, nodes, persistBoard, serverLoaded, viewport]);

  useEffect(() => () => {
    for (const timer of pollTimers.current) window.clearTimeout(timer);
    pollTimers.current.clear();
  }, []);

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  const applyGeneration = useCallback((generation: ImageGenerationJob) => {
    const resultNodeId = `result-${generation.id}`;
    setNodes((current) => {
      const source = current.find((node) => node.id === generation.sourceNodeId);
      const updated = current.map((node) => node.id === generation.sourceNodeId ? {
        ...node,
        generationId: generation.id,
        generationStatus: generation.status,
        progress: generation.progress,
        stage: generation.status === "failed" ? (generation.errorMessage || "Falhou") : generation.stage,
      } : node);

      if (generation.status !== "completed" || !generation.resultAssetId || !source) return updated;
      if (updated.some((node) => node.id === resultNodeId)) return updated;

      const resultNode: CanvasNode = {
        id: resultNodeId,
        kind: "result_image",
        x: source.x + NODE_W + 140,
        y: source.y,
        title: "Resultado imagem",
        text: "",
        composition: "free",
        clothes: "free",
        scene: "free",
        identity: source.identity,
        assetId: generation.resultAssetId,
        assetUrl: `/api/library/${generation.resultAssetId}/content`,
        generationId: generation.id,
        generationStatus: "completed",
        progress: 100,
        stage: "Concluído",
      };
      return [...updated, resultNode];
    });

    if (generation.status === "completed" && generation.resultAssetId) {
      setEdges((current) => current.some((edge) => edge.id === `result-edge-${generation.id}`) ? current : [...current, {
        id: `result-edge-${generation.id}`,
        source: generation.sourceNodeId,
        target: resultNodeId,
        role: "result",
      }]);
      notify("Imagem concluída");
    }
    if (generation.status === "failed") notify(generation.errorMessage || "A geração falhou");
  }, [notify]);

  const pollGeneration = useCallback((generationId: string) => {
    if (trackedGenerations.current.has(generationId)) return;
    trackedGenerations.current.add(generationId);

    const tick = async () => {
      try {
        const response = await fetch(`/api/image-generations/${generationId}`);
        if (!response.ok) throw new Error("generation_poll_failed");
        const data = await response.json() as { generation: ImageGenerationJob };
        applyGeneration(data.generation);
        if (data.generation.status === "completed" || data.generation.status === "failed") {
          trackedGenerations.current.delete(generationId);
          return;
        }
      } catch {
        trackedGenerations.current.delete(generationId);
        return;
      }

      const timer = window.setTimeout(() => {
        pollTimers.current.delete(timer);
        void tick();
      }, 1500);
      pollTimers.current.add(timer);
    };

    void tick();
  }, [applyGeneration]);

  useEffect(() => {
    if (!serverLoaded) return;
    for (const node of nodes) {
      if (node.generationId && node.generationStatus && !["completed", "failed"].includes(node.generationStatus)) {
        pollGeneration(node.generationId);
      }
    }
  }, [nodes, pollGeneration, serverLoaded]);

  const generateImage = useCallback(async (nodeId: string) => {
    try {
      const board: CanvasBoard = { version: 1, viewport, nodes, edges };
      setSaveLabel("Salvando…");
      await persistBoard(board);
      setSaveLabel("Salvo automaticamente");

      const response = await fetch("/api/image-generations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, sourceNodeId: nodeId }),
      });
      const data = await response.json().catch(() => ({})) as { generation?: ImageGenerationJob; error?: string };
      if (!response.ok || !data.generation) {
        if (data.error === "generation_prompt_required") throw new Error("Adicione uma direção ou conecte um bloco de Texto.");
        if (data.error === "generation_already_active") throw new Error("Já existe uma geração em andamento neste bloco.");
        throw new Error("Não foi possível iniciar a geração.");
      }
      applyGeneration(data.generation);
      pollGeneration(data.generation.id);
      notify("Geração enviada");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Falha ao gerar imagem");
    }
  }, [applyGeneration, edges, nodes, notify, persistBoard, pollGeneration, project.id, viewport]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - viewport.x) / viewport.zoom,
      y: (clientY - rect.top - viewport.y) / viewport.zoom,
    };
  }, [viewport]);

  const addNode = useCallback((kind: CanvasNodeKind) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const center = screenToWorld(rect.left + rect.width * 0.52, rect.top + rect.height * 0.46);
    setNodes((current) => [...current, makeNode(kind, center.x - NODE_W / 2, center.y - 80)]);
    setPaletteOpen(false);
  }, [screenToWorld]);

  const updateNode = useCallback((id: string, patch: Partial<CanvasNode>) => {
    setNodes((current) => current.map((node) => node.id === id ? { ...node, ...patch } : node));
  }, []);

  const deleteNode = useCallback((id: string) => {
    setNodes((current) => current.filter((node) => node.id !== id));
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id));
    setSelectedNodeId((current) => current === id ? null : current);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const active = document.activeElement as HTMLElement | null;
      if (active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT" || active.isContentEditable)) return;
      if (!selectedNodeId) return;
      event.preventDefault();
      deleteNode(selectedNodeId);
      notify("Bloco excluído");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteNode, notify, selectedNodeId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.ctrlKey) {
        setViewport((current) => ({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY }));
        return;
      }
      const rect = canvas.getBoundingClientRect();
      setViewport((current) => {
        const oldZoom = current.zoom;
        const zoom = Math.max(0.25, Math.min(1.6, oldZoom * Math.exp(-event.deltaY * 0.01)));
        const mx = event.clientX - rect.left;
        const my = event.clientY - rect.top;
        return {
          zoom,
          x: mx - (mx - current.x) * (zoom / oldZoom),
          y: my - (my - current.y) * (zoom / oldZoom),
        };
      });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (drag) {
        const dx = (event.clientX - drag.startX) / viewport.zoom;
        const dy = (event.clientY - drag.startY) / viewport.zoom;
        updateNode(drag.id, { x: drag.nodeX + dx, y: drag.nodeY + dy });
      }
      if (pan) {
        setViewport((current) => ({ ...current, x: pan.viewX + event.clientX - pan.startX, y: pan.viewY + event.clientY - pan.startY }));
      }
      if (connecting) setConnecting((current) => current ? { ...current, x: event.clientX, y: event.clientY } : current);
    };
    const onUp = () => { setDrag(null); setPan(null); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [connecting, drag, pan, updateNode, viewport.zoom]);

  const connectTo = useCallback((targetId: string) => {
    if (!connecting) return;
    const source = nodeMap.get(connecting.sourceId);
    const target = nodeMap.get(targetId);
    if (!source || !target || source.id === target.id) { setConnecting(null); return; }
    if (!canConnectCanvasNodes(source.kind, target.kind)) {
      notify("Essa ligação não é permitida");
      setConnecting(null);
      return;
    }
    if (edges.some((edge) => edge.source === source.id && edge.target === target.id)) {
      notify("Esses blocos já estão conectados");
      setConnecting(null);
      return;
    }
    setEdges((current) => [...current, {
      id: crypto.randomUUID(),
      source: source.id,
      target: target.id,
      role: defaultCanvasEdgeRole(source.kind, target.kind),
    }]);
    notify("Ligação criada");
    setConnecting(null);
  }, [connecting, edges, nodeMap, notify]);

  const edgeGeometry = useCallback((edge: CanvasEdge) => {
    const source = nodeMap.get(edge.source);
    const target = nodeMap.get(edge.target);
    if (!source || !target) return null;
    const x1 = source.x + NODE_W;
    const y1 = source.y + NODE_HEIGHT[source.kind] / 2;
    const x2 = target.x;
    const y2 = target.y + NODE_HEIGHT[target.kind] / 2;
    const mid = (x1 + x2) / 2;
    return { x1, y1, x2, y2, mid, labelX: (x1 + x2) / 2, labelY: (y1 + y2) / 2 };
  }, [nodeMap]);

  const showFutureAction = (label: string) => notify(`${label}: fluxo preparado; integração real entra na próxima etapa.`);

  return (
    <div className="canvasPage">
      <header className="canvasTopbar">
        <div className="canvasBrandWrap">
          <button className="canvasBrand" type="button" onClick={onExit}>MAJU STUDIO</button>
          <span className="canvasProjectName">{project.name}</span>
        </div>
        <div className="canvasTopActions">
          <span className="canvasSaveState">{saveLabel}</span>
          <button className="canvasTopButton" type="button" onClick={onTheme}>Tema</button>
          <button className="canvasTopButton" type="button" onClick={onExit}>Voltar</button>
        </div>
      </header>

      <div
        ref={canvasRef}
        className={`canvasViewport ${pan ? "panning" : ""}`}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest(".canvasNode,.canvasPalette,.canvasZoom,.edgeRoleButton")) return;
          setSelectedNodeId(null);
          setEdgeMenu(null);
          setPan({ startX: event.clientX, startY: event.clientY, viewX: viewport.x, viewY: viewport.y });
        }}
      >
        <div className="canvasWorld" style={{ width: WORLD_W, height: WORLD_H, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}>
          <svg className="canvasEdges" width={WORLD_W} height={WORLD_H}>
            {edges.map((edge) => {
              const g = edgeGeometry(edge);
              if (!g) return null;
              return (
                <g key={edge.id}>
                  <path d={`M ${g.x1} ${g.y1} C ${g.mid} ${g.y1}, ${g.mid} ${g.y2}, ${g.x2} ${g.y2}`} className="canvasEdgePath" />
                  <foreignObject x={g.labelX - 55} y={g.labelY - 15} width="110" height="30">
                    <button
                      className="edgeRoleButton"
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setEdgeMenu({ edgeId: edge.id, x: event.clientX, y: event.clientY });
                      }}
                    >
                      {ROLE_LABEL[edge.role]}
                    </button>
                  </foreignObject>
                </g>
              );
            })}
            {connecting && (() => {
              const source = nodeMap.get(connecting.sourceId);
              const point = screenToWorld(connecting.x, connecting.y);
              if (!source) return null;
              const x1 = source.x + NODE_W;
              const y1 = source.y + NODE_HEIGHT[source.kind] / 2;
              const mid = (x1 + point.x) / 2;
              return <path d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${point.y}, ${point.x} ${point.y}`} className="canvasEdgePath canvasEdgeDraft" />;
            })()}
          </svg>

          {nodes.map((node) => {
            const compatible = connecting && connecting.sourceId !== node.id && canConnectCanvasNodes(nodeMap.get(connecting.sourceId)?.kind ?? "note", node.kind);
            const generationActive = node.kind === "image" && node.generationStatus !== undefined && !["completed", "failed"].includes(node.generationStatus);
            return (
              <article
                key={node.id}
                className={`canvasNode ${selectedNodeId === node.id ? "selected" : ""} ${compatible ? "connectable" : ""}`}
                style={{ left: node.x, top: node.y }}
                onPointerDown={(event) => { event.stopPropagation(); setSelectedNodeId(node.id); setEdgeMenu(null); }}
              >
                <button
                  className="canvasPort canvasPortIn"
                  type="button"
                  aria-label="Entrada"
                  onPointerUp={(event) => { event.stopPropagation(); connectTo(node.id); }}
                />
                <button
                  className="canvasPort canvasPortOut"
                  type="button"
                  aria-label="Criar ligação"
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    setConnecting({ sourceId: node.id, x: event.clientX, y: event.clientY });
                  }}
                />

                <div
                  className="canvasNodeHeader"
                  onPointerDown={(event) => {
                    if ((event.target as HTMLElement).closest("button")) return;
                    event.stopPropagation();
                    setSelectedNodeId(node.id);
                    setDrag({ id: node.id, startX: event.clientX, startY: event.clientY, nodeX: node.x, nodeY: node.y });
                  }}
                >
                  <div className="canvasNodeHeading"><span className="canvasNodeIcon">{node.kind === "dna" ? "DNA" : node.kind === "text" ? "T" : node.kind === "video" ? "VID" : node.kind === "note" ? "N" : "IMG"}</span><div><strong>{node.title}</strong><span>{NODE_LABEL[node.kind]}</span></div></div>
                  <button className="canvasDeleteNode" type="button" onClick={() => deleteNode(node.id)} aria-label="Excluir bloco">×</button>
                </div>

                <div className="canvasNodeBody">
                  {node.kind === "text" && <textarea className="canvasTextarea" value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} />}
                  {node.kind === "note" && <textarea className="canvasTextarea canvasNote" value={node.text || "Nova nota..."} onChange={(event) => updateNode(node.id, { text: event.target.value })} />}
                  {node.kind === "upload" && <><div className="canvasMediaPlaceholder">IMAGEM OU VÍDEO</div><button className="canvasActionButton" type="button" onClick={() => showFutureAction("Upload real")}>Escolher arquivo</button></>}
                  {node.kind === "dna" && <><div className="canvasMediaPlaceholder dna">IDENTIDADE OFICIAL</div><div className="canvasSectionLabel">AUTORIDADES</div><div className="canvasPills"><span>Rosto</span><span>Corpo</span><span>Costas</span></div><div className="canvasStatus"><i /> DNA canônico ativo</div></>}

                  {node.kind === "image" && <>
                    <div className="canvasMediaPlaceholder">IMAGEM / REFERÊNCIA</div>
                    <div className="canvasSectionLabel">DIREÇÃO</div>
                    <textarea className="canvasTextarea compact" placeholder="Descreva a alteração ou geração..." value={node.text} onChange={(event) => updateNode(node.id, { text: event.target.value })} />
                    <div className="canvasSetting"><span>Composição</span><StudioSelect value={node.composition} options={[{value:"free",label:"Livre"},{value:"preserve",label:"Preservar"}]} onChange={(value) => updateNode(node.id,{ composition:value as CanvasNode["composition"] })} /></div>
                    <div className="canvasSetting"><span>Roupa</span><StudioSelect value={node.clothes} options={[{value:"free",label:"Livre"},{value:"preserve",label:"Preservar"},{value:"replace",label:"Trocar"}]} onChange={(value) => updateNode(node.id,{ clothes:value as CanvasNode["clothes"] })} /></div>
                    <div className="canvasSetting"><span>Cenário</span><StudioSelect value={node.scene} options={[{value:"free",label:"Livre"},{value:"preserve",label:"Preservar"},{value:"replace",label:"Trocar"}]} onChange={(value) => updateNode(node.id,{ scene:value as CanvasNode["scene"] })} /></div>
                    <div className="canvasSetting"><span>Identidade</span><StudioSelect value={node.identity} options={[{value:"maju",label:"MAJU"},{value:"free",label:"Livre"}]} onChange={(value) => updateNode(node.id,{ identity:value as CanvasNode["identity"] })} /></div>
                    <button className="canvasActionButton primary" type="button" disabled={generationActive} onClick={() => void generateImage(node.id)}>{generationActive ? `${node.progress ?? 0}%` : "Gerar imagem"}</button>
                    <div className="canvasStatus"><i /> {node.progress !== undefined ? `${node.progress}% · ${node.stage ?? "Processando"}` : "Pronto"}</div>
                  </>}

                  {node.kind === "video" && <>
                    <div className="canvasMediaPlaceholder video">VÍDEO FONTE</div>
                    <div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => showFutureAction("Extrair frame")}>Extrair frame</button><button className="canvasActionButton primary" type="button" onClick={() => showFutureAction("Gerar vídeo")}>Gerar vídeo</button></div>
                    <div className="canvasStatus"><i /> Pronto</div>
                  </>}

                  {node.kind === "result_image" && <><div className="canvasMediaPlaceholder result" style={node.assetUrl ? { backgroundImage: `url(${node.assetUrl})`, backgroundSize: "cover", backgroundPosition: "center", color: "transparent" } : undefined}>RESULTADO DE IMAGEM</div><div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => addNode("image")}>Criar variação</button><button className="canvasActionButton" type="button" onClick={() => addNode("video")}>Usar em vídeo</button></div></>}
                  {node.kind === "result_video" && <div className="canvasMediaPlaceholder video">RESULTADO DE VÍDEO</div>}
                </div>
              </article>
            );
          })}
        </div>

        <aside className={`canvasPalette ${paletteOpen ? "open" : ""}`} onMouseEnter={() => setPaletteOpen(true)} onMouseLeave={() => setPaletteOpen(false)}>
          <button className="canvasPaletteTrigger" type="button" onClick={() => setPaletteOpen((current) => !current)} aria-label="Abrir blocos">＋</button>
          <div className="canvasPaletteContent">
            <div className="canvasPaletteTitle">CRIAR BLOCO</div>
            <div className="canvasPaletteGrid">
              {(["text","image","video","upload","dna","note"] as CanvasNodeKind[]).map((kind) => <button key={kind} type="button" onClick={() => addNode(kind)}><strong>{NODE_LABEL[kind]}</strong><span>{kind === "text" ? "Prompt / direção" : kind === "image" ? "Geração / edição" : kind === "video" ? "Frame / motion" : kind === "upload" ? "Imagem ou vídeo" : kind === "dna" ? "Identidade oficial" : "Organização"}</span></button>)}
            </div>
            <div className="canvasPaletteDivider" />
            <div className="canvasPaletteTitle">BIBLIOTECA RÁPIDA</div>
            <button className="canvasQuickAsset" type="button" onClick={() => addNode("upload")}><span className="canvasQuickThumb" /><span><strong>Referência</strong><small>Adicionar ao Canvas</small></span></button>
            <button className="canvasQuickAsset" type="button" onClick={() => addNode("dna")}><span className="canvasQuickThumb dna" /><span><strong>DNA Maju</strong><small>Canônica</small></span></button>
          </div>
        </aside>

        <div className="canvasZoom">
          <button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: Math.max(.25, current.zoom - .1) }))}>−</button>
          <span>{Math.round(viewport.zoom * 100)}%</span>
          <button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: Math.min(1.6, current.zoom + .1) }))}>＋</button>
          <button type="button" className="fit" onClick={() => setViewport({ x: 0, y: 0, zoom: .8 })}>Ajustar</button>
        </div>
      </div>

      {edgeMenu && (() => {
        const edge = edges.find((item) => item.id === edgeMenu.edgeId);
        const target = edge ? nodeMap.get(edge.target) : null;
        if (!edge || !target) return null;
        return <div className="canvasEdgeMenu" style={{ left: Math.min(edgeMenu.x, window.innerWidth - 210), top: Math.min(edgeMenu.y, window.innerHeight - 260) }}>
          {canvasRolesForTarget(target.kind).map((role) => <button key={role} className={edge.role === role ? "active" : ""} type="button" onClick={() => { setEdges((current) => current.map((item) => item.id === edge.id ? { ...item, role } : item)); setEdgeMenu(null); }}>{ROLE_LABEL[role]}</button>)}
          <button className="danger" type="button" onClick={() => { setEdges((current) => current.filter((item) => item.id !== edge.id)); setEdgeMenu(null); }}>Remover ligação</button>
        </div>;
      })()}

      {connecting && <div className="canvasConnectionHint">Solte na entrada de um bloco compatível.</div>}
      {toast && <div className="canvasToast">{toast}</div>}
    </div>
  );
}
