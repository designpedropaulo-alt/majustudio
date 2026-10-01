import { describe, expect, it } from "vitest";
import { projectPreviewFromBoardJson } from "../src/server/project-preview";

function board(nodes: unknown[]) {
  return JSON.stringify({
    version: 2,
    viewport: { x: 0, y: 0, zoom: 0.8 },
    nodes,
    edges: [],
    groups: [],
  });
}

const baseNode = {
  x: 0,
  y: 0,
  title: "Node",
  text: "",
  composition: "free",
  clothes: "free",
  scene: "free",
  identity: "maju",
};

describe("project preview", () => {
  it("prefers generated results over ordinary Canvas media", () => {
    const preview = projectPreviewFromBoardJson(board([
      { ...baseNode, id: "upload", kind: "upload", assetId: "a", assetUrl: "/api/assets/a/content", assetMediaKind: "image" },
      { ...baseNode, id: "result", kind: "result_image", assetId: "r", assetUrl: "/api/generation-results/r/media", assetMediaKind: "image" },
    ]));
    expect(preview).toEqual({ url: "/api/generation-results/r/media", mediaKind: "image" });
  });

  it("uses a video poster before the video stream", () => {
    const preview = projectPreviewFromBoardJson(board([
      { ...baseNode, id: "video", kind: "result_video", assetId: "v", assetUrl: "/api/assets/v/content", assetMediaKind: "video", videoPosterUrl: "/api/assets/poster/content" },
    ]));
    expect(preview).toEqual({ url: "/api/assets/poster/content", mediaKind: "image" });
  });

  it("falls back to regular Canvas media and tolerates invalid boards", () => {
    expect(projectPreviewFromBoardJson(board([
      { ...baseNode, id: "upload", kind: "upload", assetId: "a", assetUrl: "/api/assets/a/content", assetMediaKind: "video" },
    ]))).toEqual({ url: "/api/assets/a/content", mediaKind: "video" });
    expect(projectPreviewFromBoardJson("not-json")).toBeNull();
    expect(projectPreviewFromBoardJson(null)).toBeNull();
  });
});
