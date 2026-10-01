import { parseCanvasBoard, type CanvasNode } from "../shared/canvas";

export type ProjectPreview = {
  url: string;
  mediaKind: "image" | "video";
};

function previewFromNode(node: CanvasNode): ProjectPreview | null {
  if (node.kind === "result_batch" && node.resultItems?.length) {
    const item = node.resultItems[node.resultItems.length - 1];
    if (item?.assetUrl) return { url: item.assetUrl, mediaKind: "image" };
  }

  if (node.kind === "result_image" && node.assetUrl) {
    return { url: node.assetUrl, mediaKind: "image" };
  }

  if (node.kind === "result_video") {
    if (node.videoPosterUrl) return { url: node.videoPosterUrl, mediaKind: "image" };
    if (node.assetUrl) return { url: node.assetUrl, mediaKind: "video" };
  }

  if (node.videoPosterUrl) return { url: node.videoPosterUrl, mediaKind: "image" };
  if (node.assetUrl && node.assetMediaKind) return { url: node.assetUrl, mediaKind: node.assetMediaKind };
  if (node.resultItems?.length) {
    const item = node.resultItems[node.resultItems.length - 1];
    if (item?.assetUrl) return { url: item.assetUrl, mediaKind: "image" };
  }
  return null;
}

export function projectPreviewFromBoardJson(boardJson: string | null | undefined): ProjectPreview | null {
  if (!boardJson) return null;
  try {
    const parsed = parseCanvasBoard(JSON.parse(boardJson));
    if (!parsed) return null;

    const preferredKinds = new Set(["result_image", "result_batch", "result_video"]);
    const reversed = [...parsed.nodes].reverse();
    for (const node of reversed) {
      if (!preferredKinds.has(node.kind)) continue;
      const preview = previewFromNode(node);
      if (preview) return preview;
    }
    for (const node of reversed) {
      const preview = previewFromNode(node);
      if (preview) return preview;
    }
    return null;
  } catch {
    return null;
  }
}
