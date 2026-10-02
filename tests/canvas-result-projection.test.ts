import { describe, expect, it } from "vitest";
import type { CanvasEdge, CanvasNode } from "../src/shared/canvas";
import { projectCanvasResults } from "../src/client/canvas-result-projection";

function node(id: string, kind: CanvasNode["kind"]): CanvasNode {
  return { id, kind, x: 0, y: 0, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "maju" };
}

describe("Canvas result visual projection", () => {
  it("hides a paired result and its result edge without mutating persisted data", () => {
    const nodes = [node("generator", "image"), { ...node("result", "result_image"), assetId: "asset-1", assetUrl: "/media/1" }];
    const edges: CanvasEdge[] = [{ id: "result-edge", source: "generator", target: "result", role: "result" }];
    const before = JSON.stringify({ nodes, edges });

    const view = projectCanvasResults(nodes, edges);

    expect(view.hiddenNodeIds.has("result")).toBe(true);
    expect(view.hiddenEdgeIds.has("result-edge")).toBe(true);
    expect(view.resultByGeneratorId.get("generator")?.id).toBe("result");
    expect(view.resultsByGeneratorId.get("generator")?.map((item) => item.id)).toEqual(["result"]);
    expect(view.visualEdges).toEqual([]);
    expect(JSON.stringify({ nodes, edges })).toBe(before);
  });

  it("reanchors downstream result connections visually while preserving the raw edge", () => {
    const nodes = [node("generator", "image"), node("result", "result_image"), node("video", "video_animate")];
    const edges: CanvasEdge[] = [
      { id: "result-edge", source: "generator", target: "result", role: "result" },
      { id: "animate-edge", source: "result", target: "video", role: "anchor" },
    ];

    const view = projectCanvasResults(nodes, edges);

    expect(view.visualEdges).toEqual([{ id: "animate-edge", source: "generator", target: "video", role: "anchor" }]);
    expect(edges[1]).toEqual({ id: "animate-edge", source: "result", target: "video", role: "anchor" });
  });

  it("keeps unpaired legacy result nodes visible", () => {
    const result = node("orphan", "result_image");
    const view = projectCanvasResults([result], []);
    expect(view.hiddenNodeIds.size).toBe(0);
    expect(view.resultByGeneratorId.size).toBe(0);
  });

  it("shows the newest appended result when a generator has generation history", () => {
    const nodes = [node("generator", "image"), node("old", "result_image"), node("new", "result_image")];
    const edges: CanvasEdge[] = [
      { id: "old-edge", source: "generator", target: "old", role: "result" },
      { id: "new-edge", source: "generator", target: "new", role: "result" },
    ];
    const view = projectCanvasResults(nodes, edges);
    expect(view.resultByGeneratorId.get("generator")?.id).toBe("new");
    expect([...view.hiddenNodeIds]).toEqual(expect.arrayContaining(["old", "new"]));
  });

  it("attaches xN image variations to the projected latest result only", () => {
    const old: CanvasNode = { ...node("old", "result_image"), assetId: "asset-old", assetUrl: "/media/old" };
    const newest: CanvasNode = { ...node("new", "result_image"), assetId: "asset-new", assetUrl: "/media/new" };
    const nodes: CanvasNode[] = [node("generator", "image"), old, newest];
    const edges: CanvasEdge[] = [
      { id: "old-edge", source: "generator", target: "old", role: "result" },
      { id: "new-edge", source: "generator", target: "new", role: "result" },
    ];
    const before = JSON.stringify(nodes);

    const view = projectCanvasResults(nodes, edges);
    const projected = view.resultByGeneratorId.get("generator");

    expect(view.resultsByGeneratorId.get("generator")?.map((item) => item.id)).toEqual(["old", "new"]);
    expect(projected?.id).toBe("new");
    expect(projected?.resultItems?.map((item) => item.id)).toEqual(["old", "new"]);
    expect(JSON.stringify(nodes)).toBe(before);
    expect(newest.resultItems).toBeUndefined();
  });
});
