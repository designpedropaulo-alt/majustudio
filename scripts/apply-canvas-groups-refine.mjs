import fs from "node:fs";

function patch(path, changes) {
  let src = fs.readFileSync(path, "utf8");
  for (const [needle, replacement, label] of changes) {
    if (!src.includes(needle)) throw new Error(`Patch anchor missing (${path}): ${label}`);
    src = src.replace(needle, replacement);
  }
  fs.writeFileSync(path, src);
}

patch("src/shared/canvas.ts", [
  [
    'export type CanvasGroup = {\n  id: string;\n  name: string;\n  nodeIds: string[];\n};',
    'export type CanvasGroup = {\n  id: string;\n  name: string;\n  nodeIds: string[];\n  collapsed?: boolean;\n};',
    "CanvasGroup collapsed",
  ],
  [
    '    groups.push({ id, name, nodeIds: members });',
    '    groups.push({ id, name, nodeIds: members, collapsed: raw.collapsed === true });',
    "normalize collapsed",
  ],
]);

patch("src/client/CanvasPage.tsx", [
  [
    'import { canvasGroupBounds, createCanvasGroup, renameCanvasGroup, ungroupCanvasGroup } from "./canvas-groups";',
    'import { addNodesToCanvasGroup, canvasGroupBounds, createCanvasGroup, removeNodesFromCanvasGroup, renameCanvasGroup, setCanvasGroupCollapsed, ungroupCanvasGroup } from "./canvas-groups";',
    "group imports",
  ],
  [
    '  const ungroupSelected = useCallback(() => {\n    if (!selectedGroupId) return;\n    const next = ungroupCanvasGroup(currentBoard(), selectedGroupId);\n    commitGraph(next);\n    setSelectedGroupId(null);\n    notify("Grupo desfeito");\n  }, [commitGraph, currentBoard, notify, selectedGroupId]);',
    `  const ungroupSelected = useCallback(() => {\n    if (!selectedGroupId) return;\n    const next = ungroupCanvasGroup(currentBoard(), selectedGroupId);\n    commitGraph(next);\n    setSelectedGroupId(null);\n    notify("Grupo desfeito");\n  }, [commitGraph, currentBoard, notify, selectedGroupId]);\n  const addSelectionToGroup = useCallback(() => {\n    if (!selectedGroupId) return;\n    const chosen = [...selectedNodeIds].filter((id) => !(groups.find((group) => group.id === selectedGroupId)?.nodeIds.includes(id)));\n    if (!chosen.length) { notify("Selecione blocos fora do grupo para adicionar"); return; }\n    commitGraph(addNodesToCanvasGroup(currentBoard(), selectedGroupId, chosen));\n    notify(\`\${chosen.length} bloco(s) adicionados ao grupo\`);\n  }, [commitGraph, currentBoard, groups, notify, selectedGroupId, selectedNodeIds]);\n  const removeSelectionFromGroup = useCallback(() => {\n    if (!selectedGroupId) return;\n    const group = groups.find((item) => item.id === selectedGroupId);\n    if (!group) return;\n    const chosen = [...selectedNodeIds].filter((id) => group.nodeIds.includes(id));\n    if (!chosen.length) { notify("Selecione membros do grupo para remover"); return; }\n    commitGraph(removeNodesFromCanvasGroup(currentBoard(), selectedGroupId, chosen));\n    setSelectedGroupId(null);\n    notify(\`\${chosen.length} bloco(s) removidos do grupo\`);\n  }, [commitGraph, currentBoard, groups, notify, selectedGroupId, selectedNodeIds]);\n  const toggleSelectedGroupCollapsed = useCallback(() => {\n    if (!selectedGroupId) return;\n    const group = groups.find((item) => item.id === selectedGroupId);\n    if (!group) return;\n    commitGraph(setCanvasGroupCollapsed(currentBoard(), selectedGroupId, !group.collapsed));\n  }, [commitGraph, currentBoard, groups, selectedGroupId]);`,
    "group refine callbacks",
  ],
  [
    '          const selected = selectedGroupId === group.id;\n          return <section key={group.id} className={`canvasGroupFrame ${selected ? "selected" : ""}`} style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}',
    '          const selected = selectedGroupId === group.id;\n          const collapsed = group.collapsed === true;\n          return <section key={group.id} className={`canvasGroupFrame ${selected ? "selected" : ""} ${collapsed ? "collapsed" : ""}`} style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: collapsed ? 42 : bounds.height }}',
    "collapsed frame",
  ],
  [
    '<strong onDoubleClick={(event) => { event.stopPropagation(); const name = window.prompt("Nome do grupo", group.name); if (!name?.trim()) return; commitGraph(renameCanvasGroup(currentBoard(), group.id, name)); }}>{group.name}</strong><span>{group.nodeIds.length} blocos</span><button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); commitGraph(ungroupCanvasGroup(currentBoard(), group.id)); setSelectedGroupId(null); notify("Grupo desfeito"); }}>Desagrupar</button>',
    '<strong onDoubleClick={(event) => { event.stopPropagation(); const name = window.prompt("Nome do grupo", group.name); if (!name?.trim()) return; commitGraph(renameCanvasGroup(currentBoard(), group.id, name)); }}>{group.name}</strong><span>{group.nodeIds.length} blocos</span><button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); commitGraph(setCanvasGroupCollapsed(currentBoard(), group.id, !group.collapsed)); setSelectedGroupId(group.id); }}>{group.collapsed ? "Expandir" : "Recolher"}</button><button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); commitGraph(ungroupCanvasGroup(currentBoard(), group.id)); setSelectedGroupId(null); notify("Grupo desfeito"); }}>Desagrupar</button>',
    "collapse button",
  ],
  [
    '{nodes.map((node) => {\n          const compatible = connecting',
    '{nodes.map((node) => {\n          const collapsedOwner = groups.find((group) => group.collapsed && group.nodeIds.includes(node.id));\n          if (collapsedOwner) return null;\n          const compatible = connecting',
    "hide collapsed members",
  ],
  [
    '{selectedNodeIds.size > 1 && !connecting && !marquee && <div className="canvasConnectionHint">{selectedNodeIds.size} blocos selecionados · ⌘/Ctrl+G agrupa · snap ativo · Alt ao arrastar desliga o snap · setas movem 1px · Shift+setas movem 10px · ⌘/Ctrl+Z desfazer</div>}',
    '{selectedNodeIds.size > 1 && !connecting && !marquee && <div className="canvasConnectionHint">{selectedNodeIds.size} blocos selecionados · ⌘/Ctrl+G agrupa · snap ativo · Alt ao arrastar desliga o snap · setas movem 1px · Shift+setas movem 10px · ⌘/Ctrl+Z desfazer</div>}{selectedGroupId && <div className="canvasGroupToolbar" onPointerDown={(event) => event.stopPropagation()}><button type="button" onClick={toggleSelectedGroupCollapsed}>{groups.find((group) => group.id === selectedGroupId)?.collapsed ? "Expandir grupo" : "Recolher grupo"}</button><button type="button" onClick={addSelectionToGroup}>Adicionar seleção</button><button type="button" onClick={removeSelectionFromGroup}>Remover seleção</button><button type="button" onClick={ungroupSelected}>Desagrupar</button></div>}',
    "group toolbar",
  ],
]);

let css = fs.readFileSync("src/client/canvas-groups-ui.css", "utf8");
css += '\n.canvasGroupFrame.collapsed{background:color-mix(in srgb,currentColor 5%,transparent);overflow:hidden}.canvasGroupFrame.collapsed .canvasGroupHeader{top:9px}.canvasGroupToolbar{position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:46;display:flex;gap:5px;padding:6px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:12px;background:color-mix(in srgb,Canvas 94%,transparent);box-shadow:0 12px 34px rgba(0,0,0,.14);backdrop-filter:blur(14px)}.canvasGroupToolbar button{border:0;border-radius:8px;padding:7px 9px;background:color-mix(in srgb,currentColor 8%,transparent);color:inherit;font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}\n';
fs.writeFileSync("src/client/canvas-groups-ui.css", css);

fs.writeFileSync("tests/canvas-groups-refine.test.ts", `import { describe, expect, it } from "vitest";\nimport { addNodesToCanvasGroup, createCanvasGroup, removeNodesFromCanvasGroup, setCanvasGroupCollapsed } from "../src/client/canvas-groups";\nimport { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../src/shared/canvas";\n\nconst node = (id: string): CanvasNode => ({ id, kind: "text", x: 0, y: 0, title: id, text: "", composition: "free", clothes: "free", scene: "free", identity: "free" });\nconst board = (): CanvasBoard => ({ version: 2, viewport: { x: 0, y: 0, zoom: 1 }, nodes: [node("a"), node("b"), node("c"), node("d")], edges: [], groups: [] });\n\ndescribe("Canvas group refinement", () => {\n  it("persists collapsed state", () => {\n    const grouped = createCanvasGroup(board(), ["a", "b"], "g1");\n    const collapsed = setCanvasGroupCollapsed(grouped, "g1", true);\n    expect(parseCanvasBoard(collapsed)?.groups?.[0].collapsed).toBe(true);\n  });\n  it("moves incoming nodes between groups", () => {\n    let current = createCanvasGroup(board(), ["a", "b"], "g1");\n    current = createCanvasGroup(current, ["c", "d"], "g2");\n    current = addNodesToCanvasGroup(current, "g1", ["c"]);\n    expect(current.groups?.find((g) => g.id === "g1")?.nodeIds).toEqual(["a", "b", "c"]);\n    expect(current.groups?.some((g) => g.id === "g2")).toBe(false);\n  });\n  it("removes members and drops groups smaller than two", () => {\n    const grouped = createCanvasGroup(board(), ["a", "b", "c"], "g1");\n    const trimmed = removeNodesFromCanvasGroup(grouped, "g1", ["a", "b"]);\n    expect(trimmed.groups).toEqual([]);\n  });\n});\n`);
