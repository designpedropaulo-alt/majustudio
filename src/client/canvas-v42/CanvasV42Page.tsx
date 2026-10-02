import { useMemo, useRef, useState } from "react";
import "./canvas-v42.css";

type NodeKind = "image" | "video" | "upload" | "dna" | "prompt" | "multiref";
type CanvasNode = {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  prompt?: string;
  refs?: string[];
};
type Edge = { id: string; source: string; target: string };
type Point = { x: number; y: number };

const NODE_W = 142;
const NODE_H = 236;

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function kindLabel(kind: NodeKind) {
  if (kind === "image") return "Imagem";
  if (kind === "video") return "Vídeo";
  if (kind === "upload") return "Upload";
  if (kind === "dna") return "DNA Maju";
  if (kind === "prompt") return "Texto / Prompt";
  return "Múltiplas refs";
}

export function CanvasV42Page() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mode, setMode] = useState<"image" | "video">("image");
  const [prompt, setPrompt] = useState("");
  const [drag, setDrag] = useState<null | { id: string; start: Point; origin: Point }>(null);
  const [connection, setConnection] = useState<null | { source: string; pointer: Point }>(null);

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  function createNode(kind: NodeKind, point?: Point) {
    const viewport = viewportRef.current?.getBoundingClientRect();
    const baseX = point?.x ?? Math.max(24, ((viewport?.width ?? 900) - NODE_W) / 2 - 160 + nodes.length * 18);
    const baseY = point?.y ?? 110 + (nodes.length % 4) * 22;
    const node: CanvasNode = {
      id: uid(kind),
      kind,
      x: baseX,
      y: baseY,
      refs: kind === "multiref" ? [] : undefined,
      prompt: kind === "prompt" ? "" : undefined,
    };
    setNodes((current) => [...current, node]);
    setSelected(new Set([node.id]));
    setPaletteOpen(false);
  }

  function beginDrag(event: React.PointerEvent, node: CanvasNode) {
    if ((event.target as HTMLElement).closest("button,input,textarea")) return;
    if (event.shiftKey) {
      setSelected((current) => {
        const next = new Set(current);
        next.has(node.id) ? next.delete(node.id) : next.add(node.id);
        return next;
      });
    } else if (!selected.has(node.id)) {
      setSelected(new Set([node.id]));
    }
    setDrag({ id: node.id, start: { x: event.clientX, y: event.clientY }, origin: { x: node.x, y: node.y } });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveDrag(event: React.PointerEvent) {
    if (!drag) return;
    const dx = event.clientX - drag.start.x;
    const dy = event.clientY - drag.start.y;
    const selectedIds = selected.has(drag.id) ? selected : new Set([drag.id]);
    setNodes((current) => current.map((node) => {
      if (!selectedIds.has(node.id)) return node;
      if (node.id === drag.id) return { ...node, x: Math.max(8, drag.origin.x + dx), y: Math.max(8, drag.origin.y + dy) };
      return { ...node, x: Math.max(8, node.x + dx), y: Math.max(8, node.y + dy) };
    }));
    setDrag({ ...drag, start: { x: event.clientX, y: event.clientY }, origin: { x: drag.origin.x + dx, y: drag.origin.y + dy } });
  }

  function endDrag() {
    setDrag(null);
  }

  function organize() {
    const gapX = 28;
    const gapY = 28;
    const cols = 4;
    setNodes((current) => current.map((node, index) => ({
      ...node,
      x: 34 + (index % cols) * (NODE_W + gapX),
      y: 34 + Math.floor(index / cols) * (NODE_H + gapY),
    })));
  }

  function addRef(nodeId: string) {
    setNodes((current) => current.map((node) => node.id === nodeId
      ? { ...node, refs: [...(node.refs ?? []), uid("ref")] }
      : node));
  }

  function startConnection(event: React.PointerEvent, nodeId: string) {
    event.stopPropagation();
    const rect = viewportRef.current?.getBoundingClientRect();
    setConnection({ source: nodeId, pointer: { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) } });
  }

  function updateConnection(event: React.PointerEvent) {
    if (!connection) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    setConnection({ ...connection, pointer: { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) } });
  }

  function finishConnection(event: React.PointerEvent) {
    if (!connection) return;
    const target = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
    if (target && target !== connection.source) {
      setEdges((current) => [...current, { id: uid("edge"), source: connection.source, target }]);
    }
    setConnection(null);
  }

  function anchor(node: CanvasNode, side: "left" | "right") {
    const width = node.kind === "prompt" ? 250 : node.kind === "multiref" && (node.refs?.length ?? 0) > 0 ? Math.min(500, 250 + Math.floor(((node.refs?.length ?? 1) - 1) / 4) * 80) : NODE_W;
    const height = node.kind === "prompt" ? 240 : NODE_H;
    return { x: side === "right" ? node.x + width : node.x, y: node.y + height / 2 };
  }

  return (
    <div className="v42Page">
      <header className="v42Topbar">
        <button className="v42Brand" type="button">MAJUSTUDIO</button>
        <div className="v42Project">Canvas v42 isolado</div>
        <div className="v42TopRight"><span>Preview seguro</span></div>
      </header>

      <main
        ref={viewportRef}
        className="v42Viewport"
        onPointerMove={(event) => { moveDrag(event); updateConnection(event); }}
        onPointerUp={(event) => { endDrag(); finishConnection(event); }}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) setSelected(new Set());
        }}
      >
        <svg className="v42Edges" aria-hidden="true">
          {edges.map((edge) => {
            const source = nodeMap.get(edge.source);
            const target = nodeMap.get(edge.target);
            if (!source || !target) return null;
            const a = anchor(source, "right");
            const b = anchor(target, "left");
            const dx = Math.max(60, Math.abs(b.x - a.x) * .5);
            return <path key={edge.id} d={`M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`} />;
          })}
          {connection && (() => {
            const source = nodeMap.get(connection.source);
            if (!source) return null;
            const a = anchor(source, "right");
            const b = connection.pointer;
            const dx = Math.max(60, Math.abs(b.x - a.x) * .5);
            return <path className="draft" d={`M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`} />;
          })()}
        </svg>

        {nodes.map((node) => (
          <article
            key={node.id}
            data-node-id={node.id}
            className={`v42Node v42Node-${node.kind} ${selected.has(node.id) ? "selected" : ""}`}
            style={{ left: node.x, top: node.y }}
            onPointerDown={(event) => beginDrag(event, node)}
          >
            <button className="v42Port in" type="button" aria-label="Entrada" />
            <button className="v42Port out" type="button" aria-label="Saída" onPointerDown={(event) => startConnection(event, node.id)}>＋</button>

            {node.kind === "prompt" ? (
              <textarea
                className="v42PromptNodeInput"
                value={node.prompt ?? ""}
                placeholder="Digite o prompt aqui..."
                onChange={(event) => setNodes((current) => current.map((item) => item.id === node.id ? { ...item, prompt: event.target.value } : item))}
              />
            ) : node.kind === "multiref" ? (
              (node.refs?.length ?? 0) === 0 ? (
                <button className="v42EmptyMedia" type="button" onClick={() => addRef(node.id)}>
                  <span className="v42EmptyIcon">↑</span>
                  <strong>Múltiplas refs</strong>
                  <small>Clique para adicionar imagens</small>
                </button>
              ) : (
                <div className="v42RefGroup">
                  <div className="v42RefGroupHead"><strong>Múltiplas refs</strong><span>{node.refs?.length}</span></div>
                  <div className="v42RefGrid">
                    {node.refs?.map((ref, index) => <div key={ref} className={`v42Ref ref${(index % 6) + 1}`} />)}
                    <button className="v42RefAdd" type="button" onClick={() => addRef(node.id)}>＋<span>Adicionar</span></button>
                  </div>
                </div>
              )
            ) : (
              <button className={`v42EmptyMedia kind-${node.kind}`} type="button">
                <span className="v42EmptyIcon">{node.kind === "video" ? "▶" : node.kind === "dna" ? "◎" : node.kind === "image" ? "▧" : "↑"}</span>
                <strong>{kindLabel(node.kind)}</strong>
                {node.kind !== "dna" && <small>{node.kind === "upload" ? "Suba um arquivo" : "Node vazio"}</small>}
              </button>
            )}
          </article>
        ))}

        <button className="v42Organize" type="button" onClick={organize}>Organizar</button>

        {paletteOpen && (
          <section className="v42Palette" onPointerDown={(event) => event.stopPropagation()}>
            {(["upload", "image", "video", "prompt", "multiref", "dna"] as NodeKind[]).map((kind) => (
              <button key={kind} type="button" onClick={() => createNode(kind)}>
                <span>{kind === "video" ? "▶" : kind === "dna" ? "◎" : kind === "prompt" ? "✎" : kind === "multiref" ? "▦" : kind === "image" ? "▧" : "↑"}</span>
                <strong>{kindLabel(kind)}</strong>
              </button>
            ))}
          </section>
        )}

        <section className="v42Composer" onPointerDown={(event) => event.stopPropagation()}>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="O que você quer criar?" />
          <div className="v42ComposerFooter">
            <div className="v42ComposerLeft">
              <button className="v42Circle" type="button" onClick={() => setPaletteOpen((current) => !current)}>＋</button>
              <div className="v42ModeSwitch">
                <button className={mode === "image" ? "active" : ""} type="button" onClick={() => setMode("image")}>Imagem</button>
                <button className={mode === "video" ? "active" : ""} type="button" onClick={() => setMode("video")}>Vídeo</button>
              </div>
            </div>
            <div className="v42ComposerRight">
              <button className="v42Summary" type="button">{mode === "image" ? "Imagem · 4:5 · 2K · x1" : "Vídeo · 9:16 · 720p · 8s · x1"}</button>
              <button className="v42Send" type="button" disabled={!prompt.trim()} onClick={() => createNode(mode)}>→</button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
