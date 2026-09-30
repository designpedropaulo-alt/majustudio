import { describe, expect, it } from "vitest";
import { connectedMentionOptions, mentionTrigger } from "../src/client/CanvasPromptMentions";
import { resolvePromptMentions } from "../src/server/generation-preflight-routes";
import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../src/shared/canvas";
import type { GenerationPreflightIssue } from "../src/shared/generation";

function node(id: string, title: string, kind: CanvasNode["kind"], assetMediaKind?: "image" | "video"): CanvasNode {
  return {
    id,
    title,
    kind,
    x: 0,
    y: 0,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "free",
    assetMediaKind,
  };
}

describe("Canvas connected prompt mentions", () => {
  it("offers only nodes directly connected into the current node", () => {
    const target = node("motion", "Replicar movimento", "video_replicate");
    const image = node("image-1", "Imagem 1", "result_image", "image");
    const video = node("video-1", "Vídeo 1", "result_video", "video");
    const unrelated = node("image-2", "Imagem fora", "result_image", "image");
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 0.8 },
      nodes: [target, image, video, unrelated],
      edges: [
        { id: "e1", source: image.id, target: target.id, role: "anchor" },
        { id: "e2", source: video.id, target: target.id, role: "source" },
        { id: "e3", source: target.id, target: unrelated.id, role: "result" },
      ],
    };

    expect(connectedMentionOptions(board, target.id).map(({ node, role }) => [node.id, role])).toEqual([
      ["image-1", "anchor"],
      ["video-1", "source"],
    ]);
  });

  it("opens mention lookup only for the active @ expression", () => {
    const emptyMention = "A modelo da @";
    const filteredMention = "Use @Imagem";
    expect(mentionTrigger(emptyMention, emptyMention.length)).toEqual({ start: 12, query: "" });
    expect(mentionTrigger(filteredMention, filteredMention.length)).toEqual({ start: 4, query: "Imagem" });
    expect(mentionTrigger("email@site.com", "email@site.com".length)).toBeNull();
  });

  it("persists structured mentions when the Canvas board is parsed", () => {
    const parsed = parseCanvasBoard({
      version: 2,
      viewport: { x: 0, y: 0, zoom: 0.8 },
      nodes: [{
        ...node("motion", "Replicar movimento", "video_replicate"),
        text: "A modelo da @Imagem 1 replica @Vídeo 1",
        promptMentions: [
          { sourceNodeId: "image-1", sourceKind: "result_image", role: "anchor", label: "Imagem 1", assetId: "asset-image" },
          { sourceNodeId: "video-1", sourceKind: "result_video", role: "source", label: "Vídeo 1", assetId: "asset-video" },
        ],
      }, node("image-1", "Imagem 1", "result_image", "image"), node("video-1", "Vídeo 1", "result_video", "video")],
      edges: [
        { id: "e1", source: "image-1", target: "motion", role: "anchor" },
        { id: "e2", source: "video-1", target: "motion", role: "source" },
      ],
    });

    expect(parsed?.nodes[0].promptMentions).toEqual([
      { sourceNodeId: "image-1", sourceKind: "result_image", role: "anchor", label: "Imagem 1", assetId: "asset-image" },
      { sourceNodeId: "video-1", sourceKind: "result_video", role: "source", label: "Vídeo 1", assetId: "asset-video" },
    ]);
  });

  it("resolves mentions from the current direct connection and current asset", () => {
    const target = {
      ...node("motion", "Replicar movimento", "video_replicate"),
      text: "A modelo da @Imagem 1 replica @Vídeo 1",
      promptMentions: [
        { sourceNodeId: "image-1", sourceKind: "result_image" as const, role: "anchor" as const, label: "Imagem 1", assetId: "stale-image" },
        { sourceNodeId: "video-1", sourceKind: "result_video" as const, role: "source" as const, label: "Vídeo 1", assetId: "stale-video" },
      ],
    };
    const image = { ...node("image-1", "Imagem atual", "result_image", "image"), assetId: "asset-image" };
    const video = { ...node("video-1", "Vídeo atual", "result_video", "video"), assetId: "asset-video" };
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 0.8 },
      nodes: [target, image, video],
      edges: [
        { id: "e1", source: image.id, target: target.id, role: "anchor" },
        { id: "e2", source: video.id, target: target.id, role: "source" },
      ],
    };
    const issues: GenerationPreflightIssue[] = [];

    const resolved = resolvePromptMentions(board, target, issues);

    expect(issues).toEqual([]);
    expect(resolved.text).toContain('referência conectada "Imagem atual" (papel: anchor)');
    expect(resolved.text).toContain('referência conectada "Vídeo atual" (papel: source)');
    expect(resolved.mentions.map((mention) => [mention.sourceNodeId, mention.role, mention.assetId])).toEqual([
      ["image-1", "anchor", "asset-image"],
      ["video-1", "source", "asset-video"],
    ]);
  });

  it("rejects a structured mention when its source is no longer connected", () => {
    const target = {
      ...node("motion", "Replicar movimento", "video_replicate"),
      text: "Use @Imagem 1",
      promptMentions: [
        { sourceNodeId: "image-1", sourceKind: "result_image" as const, role: "anchor" as const, label: "Imagem 1", assetId: "asset-image" },
      ],
    };
    const image = { ...node("image-1", "Imagem 1", "result_image", "image"), assetId: "asset-image" };
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 0.8 },
      nodes: [target, image],
      edges: [],
    };
    const issues: GenerationPreflightIssue[] = [];

    const resolved = resolvePromptMentions(board, target, issues);

    expect(resolved.mentions).toEqual([]);
    expect(issues).toEqual([expect.objectContaining({ code: "prompt_mention_not_connected", nodeId: "image-1" })]);
  });
});
