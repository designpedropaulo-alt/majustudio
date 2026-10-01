import { describe, expect, it } from "vitest";
import { addNodesToCanvasGroup, createCanvasGroup, removeNodesFromCanvasGroup, setCanvasGroupCollapsed } from "../src/client/canvas-groups";
import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../src/shared/canvas";

const node = (id: string): CanvasNode => ({ id, kind: "text", x: 0, y: 0, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" });
const board = (): CanvasBoard => ({ version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [node("a"), node("b"), node("c"), node("d")], edges: [], groups: [] });

describe("Canvas group refinement", () => {
  it("persists collapsed state", () => { const grouped = createCanvasGroup(board(), ["a", "b"], "g1"); const collapsed = setCanvasGroupCollapsed(grouped, "g1", true); expect(parseCanvasBoard(collapsed)?.groups?.[0].collapsed).toBe(true); });
  it("moves incoming nodes between groups", () => { let current = createCanvasGroup(board(), ["a", "b"], "g1"); current = createCanvasGroup(current, ["c", "d"], "g2"); current = addNodesToCanvasGroup(current, "g1", ["c"]); expect(current.groups?.find((g) => g.id === "g1")?.nodeIds).toEqual(["a", "b", "c"]); expect(current.groups?.some((g) => g.id === "g2")).toBe(false); });
  it("removes members and drops groups smaller than two", () => { const grouped = createCanvasGroup(board(), ["a", "b", "c"], "g1"); const trimmed = removeNodesFromCanvasGroup(grouped, "g1", ["a", "b"]); expect(trimmed.groups).toEqual([]); });
});
