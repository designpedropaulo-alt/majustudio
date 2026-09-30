import type { CanvasNode } from "../shared/canvas";
import "./canvas-media-actions.css";

type MediaAction = "reference" | "variation" | "animate" | "motion";

type Props = {
  node: CanvasNode;
  left: number;
  top: number;
  onAction: (action: MediaAction) => void;
};

function mediaKind(node: CanvasNode) {
  if (node.kind === "result_video") return "video";
  if (node.kind === "result_image") return "image";
  return node.assetMediaKind;
}

export function CanvasMediaContextBar({ node, left, top, onAction }: Props) {
  if (!node.assetId || !node.assetUrl) return null;
  const kind = mediaKind(node);
  if (kind !== "image" && kind !== "video") return null;

  return <div className="canvasMediaContextBar" style={{ left, top }} onPointerDown={(event) => event.stopPropagation()}>
    <span className="canvasMediaContextLabel">Usar mídia</span>
    {kind === "image" ? <>
      <button type="button" onClick={() => onAction("reference")}>Referência</button>
      <button type="button" onClick={() => onAction("variation")}>Variação</button>
      <button className="primary" type="button" onClick={() => onAction("animate")}>Animar</button>
    </> : <button className="primary" type="button" onClick={() => onAction("motion")}>Replicar movimento</button>}
  </div>;
}
