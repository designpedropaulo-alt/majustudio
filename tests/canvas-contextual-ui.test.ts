import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-contextual.css", "utf8");
const recoveryCss = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
const mediaCss = fs.readFileSync("src/client/canvas-media.css", "utf8");
const sharedCanvas = fs.readFileSync("src/shared/canvas.ts", "utf8");

describe("contextual Canvas UI", () => {
  it("keeps generation nodes compact and moves heavy controls to a contextual inspector", () => {
    expect(canvas).toContain("canvasCompactSummary");
    expect(canvas).toContain("CanvasContextInspector");
    expect(css).toContain(".canvasContextInspector");
    expect(css).toContain(".canvasNode-image > .canvasNodeBody");
    expect(css).toContain("display: none");
  });

  it("supports click and drag creation from the Canvas palette", () => {
    expect(canvas).toContain("DRAG_NODE_MIME");
    expect(canvas).toContain("draggable");
    expect(canvas).toContain("onDragStart");
    expect(canvas).toContain("onDrop");
  });

  it("selects a node or its selected group from the drag header before dragging", () => {
    expect(canvas).toContain("const ids = selectedNodeIds.has(node.id) && selectedNodeIds.size > 1 ? [...selectedNodeIds] : [node.id]");
    expect(canvas).toContain("if (ids.length === 1 && !selectedNodeIds.has(node.id)) selectOnlyNode(node.id)");
    expect(canvas).toContain("setDrag({ ids, startX: event.clientX, startY: event.clientY, origins, beforeBoard: currentBoard() })");
  });

  it("keeps semantic edges visually quiet without hiding selected edges", () => {
    expect(canvas).toContain("function smoothEdgePath");
    expect(canvas).toContain("d={g.path}");
    expect(canvas).toContain("ROLE_LABEL");
    expect(recoveryCss).toContain(".contextualCanvas .edgeRoleButton");
    expect(recoveryCss).toMatch(/opacity:\s*0/);
    expect(recoveryCss).toContain(".contextualCanvas .edgeRoleButton.selected");
    expect(recoveryCss).toMatch(/opacity:\s*1/);
  });

  it("keeps image, animation and motion settings from the approved contextual Canvas", () => {
    expect(inspector).toContain("Modelo");
    expect(inspector).toContain("Qualidade");
    expect(inspector).toContain("Resolução");
    expect(inspector).toContain("Proporção");
    expect(inspector).toContain("Preservação");
    expect(inspector).toContain("DNA MAJU");
    expect(inspector).toContain("Duração");
    expect(inspector).toContain("Movimento");
    expect(inspector).toContain("Orientação");
    expect(inspector).toContain("CanvasImageAnimationControl");
    expect(inspector).toContain("CanvasMotionTransferControl");
  });

  it("keeps typed semantic connection roles and media-aware defaults available", () => {
    for (const role of ["prompt", "reference", "composition", "clothes", "scene", "identity", "source", "anchor", "batch", "frame"]) {
      expect(sharedCanvas).toContain(`\"${role}\"`);
    }
    expect(sharedCanvas).toContain("canvasRolesForTarget");
    expect(sharedCanvas).toContain("defaultCanvasEdgeRole");
    expect(sharedCanvas).toContain("defaultCanvasEdgeRoleForNodes");
    expect(sharedCanvas).toContain('source.assetMediaKind === "image"');
    expect(sharedCanvas).toContain('source.assetMediaKind === "video"');
  });

  it("keeps breathing room inside the upload node", () => {
    expect(mediaCss).toContain(".contextualCanvas .canvasNode-upload .canvasNodeHeader");
    expect(mediaCss).toContain("padding: 4px 10px 10px !important");
    expect(mediaCss).toContain(".contextualCanvas .canvasNode-upload .canvasNodeBody");
    expect(mediaCss).toContain("padding: 0 10px 12px !important");
    expect(mediaCss).toContain("margin-top: 14px");
    expect(mediaCss).toContain("margin-top: 13px");
  });

  it("keeps the final recovery layer intentionally focused on graph and overlays", () => {
    expect(canvas).toContain('import "./canvas-recovery.css"');
    expect(recoveryCss).toContain("Final graph + overlay ownership");
    expect(recoveryCss).toContain("This layer owns menus, ports and edges only");
    expect(recoveryCss).not.toContain(".contextualCanvas .canvasNodeHeading strong");
    expect(recoveryCss).not.toContain(".contextualCanvas .canvasCompactPrompt");
    expect(recoveryCss).toMatch(/max-height:\s*min\(320px,calc\(100vh - 96px\)\)/);
    expect(recoveryCss).toContain(".canvasPort");
    expect(recoveryCss).toContain(".canvasEdgePath");
  });
});
