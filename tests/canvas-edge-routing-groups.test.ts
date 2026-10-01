import { describe, expect, it } from "vitest";
import { canvasEdgeAnchors, collapsedGroupExternalEdgeCount } from "../src/client/canvas-edge-routing";
import type { CanvasEdge, CanvasGroup, CanvasNode } from "../src/shared/canvas";

const node = (id: string, x: number, y: number): CanvasNode => ({ id, kind: "text", x, y, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" });

const nodes = [node("a", 100, 100), node("b", 320, 120), node("c", 700, 130)];
const groups: CanvasGroup[] = [{ id: "g1", name: "Grupo", nodeIds: ["a", "b"], collapsed: true }];
const sizes = { a: { width: 190, height: 140 }, b: { width: 190, height: 140 }, c: { width: 190, height: 140 } };

describe("collapsed Canvas group edge routing", () => {
  it("anchors outgoing edges on the collapsed frame instead of hidden members", () => {
    const edge: CanvasEdge = { id: "edge-1", source: "b", target: "c", role: "reference" };
    const routed = canvasEdgeAnchors({ edge, nodes, groups, sizes });
    expect(routed?.internalCollapsed).toBe(false);
    expect(routed?.source.collapsedGroupId).toBe("g1");
    expect(routed?.target.collapsedGroupId).toBeUndefined();
    expect(routed!.source.x).toBeLessThan(routed!.target.x);
  });

  it("hides edges completely internal to one collapsed group", () => {
    const edge: CanvasEdge = { id: "edge-internal", source: "a", target: "b", role: "reference" };
    expect(canvasEdgeAnchors({ edge, nodes, groups, sizes })?.internalCollapsed).toBe(true);
  });

  it("counts incoming and outgoing external connections", () => {
    const edges: CanvasEdge[] = [
      { id: "1", source: "c", target: "a", role: "reference" },
      { id: "2", source: "b", target: "c", role: "reference" },
      { id: "3", source: "a", target: "b", role: "reference" },
    ];
    expect(collapsedGroupExternalEdgeCount(groups[0], edges)).toEqual({ incoming: 1, outgoing: 1 });
  });
});
