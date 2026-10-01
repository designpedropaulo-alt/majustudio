import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { CanvasBoard, CanvasNode, CanvasPromptMention } from "../shared/canvas";
import "./canvas-prompt-mentions.css";
import "./canvas-v4-studio-fixes.css";

type MentionOption = {
  node: CanvasNode;
  role: CanvasPromptMention["role"];
};

type Props = {
  node: CanvasNode;
  board: CanvasBoard;
  onChange: (patch: Partial<CanvasNode>) => void;
};

type Trigger = { start: number; query: string } | null;

export function connectedMentionOptions(board: CanvasBoard, targetNodeId: string): MentionOption[] {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const seen = new Set<string>();
  const result: MentionOption[] = [];
  for (const edge of board.edges) {
    if (edge.target !== targetNodeId || seen.has(edge.source)) continue;
    const source = nodes.get(edge.source);
    if (!source) continue;
    seen.add(edge.source);
    result.push({ node: source, role: edge.role });
  }
  return result;
}

export function mentionTrigger(value: string, caret: number): Trigger {
  const before = value.slice(0, caret);
  const match = before.match(/(?:^|\s)@([^@\n]*)$/);
  if (!match) return null;
  const at = before.lastIndexOf("@");
  return at >= 0 ? { start: at, query: match[1].trimStart() } : null;
}

function kindLabel(node: CanvasNode) {
  if (node.kind === "dna") return "DNA";
  if (node.assetMediaKind === "video" || node.kind === "result_video") return "Vídeo";
  if (node.assetMediaKind === "image" || node.kind === "result_image" || node.kind === "image") return "Imagem";
  if (node.kind === "text") return "Texto";
  if (node.kind === "reference_batch" || node.kind === "result_batch") return "Lote";
  return "Node";
}

function roleLabel(role: CanvasPromptMention["role"]) {
  const labels: Record<string, string> = {
    prompt: "Prompt",
    reference: "Referência",
    composition: "Composição",
    clothes: "Roupa",
    scene: "Cenário",
    face: "Rosto",
    body: "Corpo",
    identity: "Identidade",
    source: "Movimento",
    anchor: "Âncora",
    frame: "Frame",
    batch: "Lote",
    other: "Referência",
  };
  return labels[role] ?? "Referência";
}

function MentionThumb({ source }: { source: CanvasNode }) {
  const isVideo = source.assetMediaKind === "video" || source.kind === "result_video";
  const imageUrl = isVideo ? source.videoPosterUrl : source.assetUrl;
  if (imageUrl) return <span className="canvasMentionThumb"><img src={imageUrl} alt="" /></span>;
  if (isVideo && source.assetUrl) return <span className="canvasMentionThumb"><video src={source.assetUrl} muted playsInline preload="metadata" /></span>;
  return <span className="canvasMentionThumb">{source.kind === "text" ? "T" : source.kind === "dna" ? "DNA" : isVideo ? "▶" : "▧"}</span>;
}

export function CanvasPromptMentions({ node, board, onChange }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [trigger, setTrigger] = useState<Trigger>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const options = useMemo(() => connectedMentionOptions(board, node.id), [board, node.id]);
  const filtered = useMemo(() => {
    if (!trigger) return [];
    const query = trigger.query.toLocaleLowerCase("pt-BR");
    return options.filter(({ node: source }) => source.title.toLocaleLowerCase("pt-BR").includes(query));
  }, [options, trigger]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus({ preventScroll: true });
      const caret = textarea.value.length;
      textarea.setSelectionRange(caret, caret);
    });
    return () => cancelAnimationFrame(frame);
  }, [node.id]);

  const updateText = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    const caret = event.target.selectionStart ?? value.length;
    const nextTrigger = mentionTrigger(value, caret);
    const mentions = (node.promptMentions ?? []).filter((mention) => value.includes(`@${mention.label}`));
    onChange({ text: value, promptMentions: mentions });
    setTrigger(nextTrigger);
    setActiveIndex(0);
  };

  const choose = (option: MentionOption) => {
    if (!trigger) return;
    const textarea = textareaRef.current;
    const caret = textarea?.selectionStart ?? node.text.length;
    const label = option.node.title.trim() || kindLabel(option.node);
    const insertion = `@${label}`;
    const text = `${node.text.slice(0, trigger.start)}${insertion} ${node.text.slice(caret)}`;
    const next: CanvasPromptMention = {
      sourceNodeId: option.node.id,
      sourceKind: option.node.kind,
      role: option.role,
      label,
      assetId: option.node.assetId,
    };
    const mentions = [...(node.promptMentions ?? []).filter((mention) => mention.sourceNodeId !== next.sourceNodeId), next];
    onChange({ text, promptMentions: mentions });
    setTrigger(null);
    requestAnimationFrame(() => {
      const nextCaret = trigger.start + insertion.length + 1;
      textarea?.focus();
      textarea?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!trigger) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setTrigger(null);
      return;
    }
    if (!filtered.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      choose(filtered[activeIndex] ?? filtered[0]);
    }
  };

  return <div className="canvasMentionPrompt" onWheelCapture={(event) => event.stopPropagation()}>
    <textarea
      ref={textareaRef}
      className="canvasTextarea compact"
      aria-label="Prompt da geração"
      value={node.text}
      placeholder="Descreva o que quer criar. Digite @ para citar uma referência conectada."
      onChange={updateText}
      onKeyDown={onKeyDown}
      onClick={(event) => setTrigger(mentionTrigger(event.currentTarget.value, event.currentTarget.selectionStart ?? 0))}
    />
    {trigger && <div className="canvasMentionMenu" role="listbox" aria-label="Referências conectadas" onWheelCapture={(event) => event.stopPropagation()}>
      {options.length === 0 ? <div className="canvasMentionEmpty">Nenhuma referência conectada. Conecte uma imagem, vídeo ou texto para usar @.</div>
        : filtered.length === 0 ? <div className="canvasMentionEmpty">Nenhuma referência corresponde a “{trigger.query}”.</div>
          : filtered.map((option, index) => <button
            key={option.node.id}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={index === activeIndex ? "active" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(option)}
          >
            <MentionThumb source={option.node} />
            <span><strong>{option.node.title}</strong><small>{kindLabel(option.node)} · {roleLabel(option.role)}</small></span>
          </button>)}
    </div>}
    {(node.promptMentions?.length ?? 0) > 0 && <div className="canvasMentionChips">
      {node.promptMentions?.map((mention) => <span key={`${mention.sourceNodeId}:${mention.role}`}>@{mention.label}</span>)}
    </div>}
  </div>;
}
