import type { CanvasNode } from "../shared/canvas";
import { downloadMedia, downloadMediaBatch } from "./media-download";

type Props = { node: CanvasNode };

export function CanvasNodeMediaDownload({ node }: Props) {
  if (node.kind === "result_image" || node.kind === "result_video" || node.kind === "dna") return null;

  const items = [
    ...(node.assetUrl ? [{ url: node.assetUrl, name: node.title || "majustudio-media", mediaKind: node.assetMediaKind }] : []),
    ...(node.referenceItems ?? []).map((item, index) => ({ url: item.assetUrl, name: item.name || `${node.title}-${index + 1}`, mediaKind: "image" as const })),
    ...(node.resultItems ?? []).map((item, index) => ({ url: item.assetUrl, name: item.name || `${node.title}-${index + 1}`, mediaKind: "image" as const })),
  ];
  if (!items.length) return null;

  return <div className="canvasActionRow">
    <button className="canvasActionButton" type="button" onClick={() => void (items.length === 1
      ? downloadMedia(items[0].url, items[0].name, items[0].mediaKind)
      : downloadMediaBatch(items))}>
      {items.length === 1 ? "Baixar" : "Baixar mídias"}
    </button>
  </div>;
}
