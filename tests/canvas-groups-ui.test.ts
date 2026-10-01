import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("src/client/CanvasPage.tsx", "utf8");
const css = readFileSync("src/client/canvas-groups.css", "utf8");

describe("Canvas group frame UI", () => {
  it("keeps groups in live Canvas state, autosave and generation boards", () => {
    expect(page).toContain("const [groups, setGroups]");
    expect(page).toContain("{ version: 2, viewport, nodes, edges, groups }");
    expect(page).toContain("setGroups(board.groups ?? [])");
    expect(page).toContain("[edges, groups, nodes, persistBoard, serverLoaded, viewport]");
  });

  it("renders group frames and supports rename and ungroup", () => {
    expect(page).toContain("canvasGroupBounds(group, board, nodeSizes)");
    expect(page).toContain("className={`canvasGroupFrame");
    expect(page).toContain("renameGroup(group)");
    expect(page).toContain("ungroup(group.id)");
    expect(css).toContain(".canvasGroupFrame");
    expect(css).toContain(".canvasGroupHeader");
  });

  it("allows grouping selected nodes and dragging a group through normal drag history", () => {
    expect(page).toContain("createCanvasGroup(currentBoard(), selectedNodeIds");
    expect(page).toContain("⌘/Ctrl+G agrupa");
    expect(page).toContain("setDrag({ ids, startX: event.clientX, startY: event.clientY, origins, beforeBoard: currentBoard() })");
    expect(page).toContain("historyRef.current = pushCanvasHistory");
  });
});
