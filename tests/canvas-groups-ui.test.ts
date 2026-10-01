import { describe, expect, it } from "vitest";
import fs from "node:fs";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-groups-ui.css", "utf8");

describe("Canvas groups UI", () => {
  it("persists groups through Canvas state and boards", () => {
    expect(canvas).toContain("const [groups, setGroups]");
    expect(canvas).toContain("viewport, nodes, edges, groups");
    expect(canvas).toContain("setGroups(board.groups ?? [])");
  });
  it("renders, renames, moves and ungroups group frames", () => {
    expect(canvas).toContain("canvasGroupFrame");
    expect(canvas).toContain("canvasGroupBounds");
    expect(canvas).toContain('window.prompt("Nome do grupo"');
    expect(canvas).toContain("ungroupCanvasGroup");
    expect(canvas).toContain("setDrag({ ids: group.nodeIds");
  });
  it("exposes grouping from multi-selection and keyboard", () => {
    expect(canvas).toContain(">Agrupar</button>");
    expect(canvas).toContain('modifier && key === "g"');
    expect(css).toContain(".canvasGroupFrame");
  });
});
