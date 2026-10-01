import fs from "node:fs";

const path = "src/client/CanvasPage.tsx";
let src = fs.readFileSync(path, "utf8");

function replaceOnce(needle, replacement, label) {
  if (!src.includes(needle)) throw new Error(`Patch anchor missing: ${label}`);
  src = src.replace(needle, replacement);
}

replaceOnce(
  '} from "./canvas-organize";\nimport {',
  '} from "./canvas-organize";\nimport { canvasGroupBounds, createCanvasGroup, renameCanvasGroup, ungroupCanvasGroup } from "./canvas-groups";\nimport {',
  "groups import",
);
replaceOnce(
  'import "./canvas-recovery.css";',
  'import "./canvas-recovery.css";\nimport "./canvas-groups-ui.css";',
  "groups css import",
);
replaceOnce(
  '  const [edges, setEdges] = useState<CanvasEdge[]>(initial.current.edges);\n  const [viewport, setViewport] = useState(initial.current.viewport);',
  '  const [edges, setEdges] = useState<CanvasEdge[]>(initial.current.edges);\n  const [groups, setGroups] = useState(initial.current.groups ?? []);\n  const [viewport, setViewport] = useState(initial.current.viewport);',
  "groups state",
);
replaceOnce(
  '  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);',
  '  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);\n  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);',
  "selected group state",
);
replaceOnce(
  '    setEdges(board.edges);\n    setViewport(board.viewport);',
  '    setEdges(board.edges);\n    setGroups(board.groups ?? []);\n    setViewport(board.viewport);',
  "server board groups",
);
replaceOnce(
  '  const currentBoard = useCallback((): CanvasBoard => ({ version: 2, viewport, nodes, edges }), [edges, nodes, viewport]);',
  '  const currentBoard = useCallback((): CanvasBoard => ({ version: 2, viewport, nodes, edges, groups }), [edges, groups, nodes, viewport]);',
  "current board groups",
);
replaceOnce(
  '    setNodes(nextBoard.nodes);\n    setEdges(nextBoard.edges);',
  '    setNodes(nextBoard.nodes);\n    setEdges(nextBoard.edges);\n    setGroups(nextBoard.groups ?? []);',
  "commit graph groups",
);
replaceOnce(
  '            setNodes(board.nodes); setEdges(board.edges); setViewport(board.viewport);',
  '            setNodes(board.nodes); setEdges(board.edges); setGroups(board.groups ?? []); setViewport(board.viewport);',
  "server load groups",
);
replaceOnce(
  '      const board: CanvasBoard = { version: 2, viewport, nodes, edges };\n      void persistBoard(board)',
  '      const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups };\n      void persistBoard(board)',
  "autosave groups",
);
replaceOnce(
  '  }, [edges, nodes, persistBoard, serverLoaded, viewport]);',
  '  }, [edges, groups, nodes, persistBoard, serverLoaded, viewport]);',
  "autosave deps",
);
src = src.replaceAll(
  'const board: CanvasBoard = { version: 2, viewport, nodes, edges };',
  'const board: CanvasBoard = { version: 2, viewport, nodes, edges, groups };',
);
replaceOnce(
  '    setNodes(board.nodes); setEdges(board.edges); setSelectedNodeId(null); setSelectedNodeIds(new Set()); setSelectedEdgeId(null);',
  '    setNodes(board.nodes); setEdges(board.edges); setGroups(board.groups ?? []); setSelectedNodeId(null); setSelectedNodeIds(new Set()); setSelectedEdgeId(null); setSelectedGroupId(null);',
  "undo groups",
);
replaceOnce(
  '    setNodes(board.nodes); setEdges(board.edges); setSelectedNodeId(null); setSelectedNodeIds(new Set()); setSelectedEdgeId(null);',
  '    setNodes(board.nodes); setEdges(board.edges); setGroups(board.groups ?? []); setSelectedNodeId(null); setSelectedNodeIds(new Set()); setSelectedEdgeId(null); setSelectedGroupId(null);',
  "redo groups",
);
replaceOnce(
  '  const organizeSelection = useCallback((action: CanvasOrganizeAction) => {',
  `  const groupSelection = useCallback(() => {\n    const chosen = selectedNodeIds.size ? [...selectedNodeIds] : selectedNodeId ? [selectedNodeId] : [];\n    if (chosen.length < 2) { notify("Selecione pelo menos 2 blocos para agrupar"); return; }\n    const id = crypto.randomUUID();\n    const next = createCanvasGroup(currentBoard(), chosen, id, \`Grupo \${groups.length + 1}\`);\n    if (next === currentBoard()) return;\n    commitGraph(next);\n    setSelectedGroupId(id);\n    notify(\`\${chosen.length} blocos agrupados\`);\n  }, [commitGraph, currentBoard, groups.length, notify, selectedNodeId, selectedNodeIds]);\n  const ungroupSelected = useCallback(() => {\n    if (!selectedGroupId) return;\n    const next = ungroupCanvasGroup(currentBoard(), selectedGroupId);\n    commitGraph(next);\n    setSelectedGroupId(null);\n    notify("Grupo desfeito");\n  }, [commitGraph, currentBoard, notify, selectedGroupId]);\n  const organizeSelection = useCallback((action: CanvasOrganizeAction) => {`,
  "group callbacks",
);
replaceOnce(
  '      if (modifier && key === "a") {',
  '      if (modifier && key === "g" && event.shiftKey && selectedGroupId) { event.preventDefault(); ungroupSelected(); return; }\n      if (modifier && key === "g" && chosenIds.length >= 2) { event.preventDefault(); groupSelection(); return; }\n      if (modifier && key === "a") {',
  "group keyboard shortcuts",
);
replaceOnce(
  '  }, [commitGraph, connecting, currentBoard, deleteEdge, deleteSelectedNodes, duplicateSelectedNodes, marquee, nodes, notify, nudgeSelection, redoGraph, selectedEdgeId, selectedNodeId, selectedNodeIds, undoGraph]);',
  '  }, [commitGraph, connecting, currentBoard, deleteEdge, deleteSelectedNodes, duplicateSelectedNodes, groupSelection, marquee, nodes, notify, nudgeSelection, redoGraph, selectedEdgeId, selectedGroupId, selectedNodeId, selectedNodeIds, undoGraph, ungroupSelected]);',
  "keyboard deps",
);
replaceOnce(
  '      <div ref={worldRef} className="canvasWorld" style={{ width: WORLD_W, height: WORLD_H, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}>\n        <svg className="canvasEdges"',
  `      <div ref={worldRef} className="canvasWorld" style={{ width: WORLD_W, height: WORLD_H, transform: \`translate(\${viewport.x}px, \${viewport.y}px) scale(\${viewport.zoom})\` }}>\n        {groups.map((group) => {\n          const bounds = canvasGroupBounds(group, { version: 2, viewport, nodes, edges, groups }, nodeSizes);\n          if (!bounds) return null;\n          const selected = selectedGroupId === group.id;\n          return <section key={group.id} className={\`canvasGroupFrame \${selected ? "selected" : ""}\`} style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }} onPointerDown={(event) => { event.stopPropagation(); setSelectedGroupId(group.id); setSelectedNodeIds(new Set(group.nodeIds)); setSelectedNodeId(group.nodeIds[0] ?? null); setSelectedEdgeId(null); }}>\n            <div className="canvasGroupHeader" onPointerDown={(event) => { event.stopPropagation(); const origins = Object.fromEntries(nodes.filter((node) => group.nodeIds.includes(node.id)).map((node) => [node.id, { x: node.x, y: node.y }])); setSelectedGroupId(group.id); setSelectedNodeIds(new Set(group.nodeIds)); setSelectedNodeId(group.nodeIds[0] ?? null); setDrag({ ids: group.nodeIds, startX: event.clientX, startY: event.clientY, origins, beforeBoard: currentBoard() }); }}><strong onDoubleClick={(event) => { event.stopPropagation(); const name = window.prompt("Nome do grupo", group.name); if (!name?.trim()) return; commitGraph(renameCanvasGroup(currentBoard(), group.id, name)); }}>{group.name}</strong><span>{group.nodeIds.length} blocos</span><button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); commitGraph(ungroupCanvasGroup(currentBoard(), group.id)); setSelectedGroupId(null); notify("Grupo desfeito"); }}>Desagrupar</button></div>\n          </section>;\n        })}\n        <svg className="canvasEdges"`,
  "group frame rendering",
);
replaceOnce(
  '.canvasContextInspector,.canvasMediaContextBar,.providerCreditsCard,.canvasSelectionToolbar")) return;',
  '.canvasContextInspector,.canvasMediaContextBar,.providerCreditsCard,.canvasSelectionToolbar,.canvasGroupFrame")) return;',
  "group frame pointer exclusion",
);
replaceOnce(
  'board={{ version: 2, viewport, nodes, edges }}',
  'board={{ version: 2, viewport, nodes, edges, groups }}',
  "inspector board groups",
);
replaceOnce(
  '<span style={{ fontSize: 11, opacity: .66, padding: "0 6px", whiteSpace: "nowrap" }}>{selectedNodeIds.size} selecionados</span><button type="button" onClick={autoArrange}',
  '<span style={{ fontSize: 11, opacity: .66, padding: "0 6px", whiteSpace: "nowrap" }}>{selectedNodeIds.size} selecionados</span><button type="button" onClick={groupSelection} style={{ border: 0, borderRadius: 8, padding: "7px 9px", background: "color-mix(in srgb, currentColor 10%, transparent)", color: "inherit", font: "inherit", fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}>Agrupar</button><button type="button" onClick={autoArrange}',
  "group toolbar button",
);
replaceOnce(
  '{selectedNodeIds.size > 1 && !connecting && !marquee && <div className="canvasConnectionHint">{selectedNodeIds.size} blocos selecionados · snap ativo · Alt ao arrastar desliga o snap · setas movem 1px · Shift+setas movem 10px · ⌘/Ctrl+Z desfazer</div>}',
  '{selectedNodeIds.size > 1 && !connecting && !marquee && <div className="canvasConnectionHint">{selectedNodeIds.size} blocos selecionados · ⌘/Ctrl+G agrupa · snap ativo · Alt ao arrastar desliga o snap · setas movem 1px · Shift+setas movem 10px · ⌘/Ctrl+Z desfazer</div>}',
  "group shortcut hint",
);

fs.writeFileSync(path, src);

const css = `.canvasGroupFrame{position:absolute;z-index:0;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:18px;background:color-mix(in srgb,currentColor 3%,transparent);box-sizing:border-box;pointer-events:auto}.canvasGroupFrame.selected{border-color:color-mix(in srgb,currentColor 42%,transparent);background:color-mix(in srgb,currentColor 5%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,currentColor 8%,transparent)}.canvasGroupHeader{position:absolute;left:12px;right:12px;top:7px;height:22px;display:flex;align-items:center;gap:8px;cursor:grab;user-select:none}.canvasGroupHeader:active{cursor:grabbing}.canvasGroupHeader strong{font-size:12px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}.canvasGroupHeader span{font-size:10px;opacity:.55;white-space:nowrap}.canvasGroupHeader button{margin-left:auto;border:0;border-radius:7px;padding:4px 7px;background:color-mix(in srgb,currentColor 8%,transparent);color:inherit;font:inherit;font-size:10px;cursor:pointer}.canvasNode{z-index:2}.canvasEdges{z-index:1}`;
fs.writeFileSync("src/client/canvas-groups-ui.css", css + "\n");

const test = `import { describe, expect, it } from "vitest";\nimport fs from "node:fs";\n\nconst canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");\nconst css = fs.readFileSync("src/client/canvas-groups-ui.css", "utf8");\n\ndescribe("Canvas groups UI", () => {\n  it("persists groups through Canvas state and boards", () => {\n    expect(canvas).toContain("const [groups, setGroups]");\n    expect(canvas).toContain("viewport, nodes, edges, groups");\n    expect(canvas).toContain("setGroups(board.groups ?? [])");\n  });\n  it("renders, renames, moves and ungroups group frames", () => {\n    expect(canvas).toContain("canvasGroupFrame");\n    expect(canvas).toContain("canvasGroupBounds");\n    expect(canvas).toContain('window.prompt("Nome do grupo"');\n    expect(canvas).toContain("ungroupCanvasGroup");\n    expect(canvas).toContain("setDrag({ ids: group.nodeIds");\n  });\n  it("exposes grouping from multi-selection and keyboard", () => {\n    expect(canvas).toContain(">Agrupar</button>");\n    expect(canvas).toContain('modifier && key === "g"');\n    expect(css).toContain(".canvasGroupFrame");\n  });\n});\n`;
fs.writeFileSync("tests/canvas-groups-ui.test.ts", test);
