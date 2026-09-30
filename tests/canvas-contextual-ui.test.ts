import fs from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-contextual.css", "utf8");
const recoveryCss = fs.readFileSync("src/client/canvas-recovery.css", "utf8");
const mediaCss = fs.readFileSync("src/client/canvas-media.css", "utf8");
const densityCss = fs.readFileSync("src/client/canvas-density.css", "utf8");
const main = fs.readFileSync("src/client/main.tsx", "utf8");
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

  it("selects a node from its drag header before dragging", () => {
    expect(canvas).toContain("setSelectedNodeId(node.id); setSelectedEdgeId(null); setEdgeMenu(null); setDrag({ id: node.id");
  });

  it("keeps curved semantic edges visible and stronger when selected", () => {
    expect(canvas).toContain("C ${g.c1} ${g.y1}, ${g.c2} ${g.y2}");
    expect(canvas).toContain("ROLE_LABEL");
    expect(recoveryCss).toContain(".contextualCanvas .edgeRoleButton");
    expect(recoveryCss).toContain("opacity: .62");
    expect(recoveryCss).toContain(".contextualCanvas .canvasEdgePath.selected");
    expect(recoveryCss).toContain("stroke-width: 2");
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

  it("keeps typed semantic connection roles available", () => {
    for (const role of ["prompt", "reference", "composition", "clothes", "scene", "identity", "source", "anchor", "batch", "frame"]) {
      expect(sharedCanvas).toContain(`\"${role}\"`);
    }
    expect(sharedCanvas).toContain("canvasRolesForTarget");
    expect(sharedCanvas).toContain("defaultCanvasEdgeRole");
  });

  it("keeps breathing room inside the upload node", () => {
    expect(mediaCss).toContain(".contextualCanvas .canvasNode-upload .canvasNodeHeader");
    expect(mediaCss).toContain("padding: 4px 10px 10px !important");
    expect(mediaCss).toContain(".contextualCanvas .canvasNode-upload .canvasNodeBody");
    expect(mediaCss).toContain("padding: 0 10px 12px !important");
    expect(mediaCss).toContain("margin-top: 14px");
    expect(mediaCss).toContain("margin-top: 13px");
  });

  it("applies one spacing and typography scale to every Canvas node", () => {
    expect(main).toContain('import "./canvas-density.css"');
    expect(densityCss).toContain(".contextualCanvas .canvasNodeHeader");
    expect(densityCss).toContain("padding: 8px 10px");
    expect(densityCss).toContain(".contextualCanvas .canvasNodeBody");
    expect(densityCss).toContain("padding: 2px 10px 12px");
    expect(densityCss).toContain(".contextualCanvas .canvasCompactSummary");
    expect(densityCss).toContain(".contextualCanvas .canvasActionButton");
    expect(densityCss).toContain("font-size: 7px");
    expect(densityCss).toContain(".contextualCanvas .canvasSetting .studioSelectTrigger");
    expect(densityCss).toContain("font-size: 7.5px");
  });
});
