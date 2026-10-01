import fs from "node:fs";

function patch(path, changes) {
  let src = fs.readFileSync(path, "utf8");
  for (const [needle, replacement, label] of changes) {
    if (!src.includes(needle)) throw new Error(`Missing patch anchor: ${label}`);
    src = src.replace(needle, replacement);
  }
  fs.writeFileSync(path, src);
}

patch("src/client/CanvasPage.tsx", [
  [
    'import {\n  autoArrangeCanvasFlow,',
    'import { canvasEdgeAnchors, collapsedGroupExternalEdgeCount } from "./canvas-edge-routing";\nimport {\n  autoArrangeCanvasFlow,',
    "edge routing import",
  ],
  [
    '  const edgeGeometry = useCallback((edge: CanvasEdge) => {\n    const source = nodeMap.get(edge.source); const target = nodeMap.get(edge.target); if (!source || !target) return null;\n    const sourceSize = nodeSizes[source.id] ?? { width: NODE_W, height: 120 };\n    const targetSize = nodeSizes[target.id] ?? { width: NODE_W, height: 120 };\n    const x1 = source.x + sourceSize.width; const y1 = source.y + sourceSize.height / 2; const x2 = target.x; const y2 = target.y + targetSize.height / 2;\n    const routed = smoothEdgePath(x1, y1, x2, y2);\n    return { x1, y1, x2, y2, ...routed };\n  }, [nodeMap, nodeSizes]);',
    '  const edgeGeometry = useCallback((edge: CanvasEdge) => {\n    const anchors = canvasEdgeAnchors({ edge, nodes, groups, sizes: nodeSizes, defaultWidth: NODE_W, defaultHeight: 120 });\n    if (!anchors || anchors.internalCollapsed) return null;\n    const x1 = anchors.source.x; const y1 = anchors.source.y; const x2 = anchors.target.x; const y2 = anchors.target.y;\n    const routed = smoothEdgePath(x1, y1, x2, y2);\n    return { x1, y1, x2, y2, collapsedSource: anchors.source.collapsedGroupId, collapsedTarget: anchors.target.collapsedGroupId, ...routed };\n  }, [groups, nodeSizes, nodes]);',
    "edge geometry",
  ],
  [
    '          const collapsed = group.collapsed === true;\n          return <section key={group.id}',
    '          const collapsed = group.collapsed === true;\n          const externalEdges = collapsed ? collapsedGroupExternalEdgeCount(group, edges) : null;\n          return <section key={group.id}',
    "collapsed counts",
  ],
  [
    '<strong>{group.name}</strong><span>{group.nodeIds.length} blocos</span><div className="canvasGroupActions">',
    '<strong>{group.name}</strong><span>{group.nodeIds.length} blocos{externalEdges ? ` · ${externalEdges.incoming} entrada${externalEdges.incoming === 1 ? "" : "s"} · ${externalEdges.outgoing} saída${externalEdges.outgoing === 1 ? "" : "s"}` : ""}</span><div className="canvasGroupActions">',
    "group connection summary",
  ],
  [
    'return <g key={edge.id}><path d={g.path} className={`canvasEdgePath ${selected ? "selected" : ""}`} />',
    'return <g key={edge.id} className={`${g.collapsedSource || g.collapsedTarget ? "canvasEdgeCollapsedGroup" : ""}`}><path d={g.path} className={`canvasEdgePath ${selected ? "selected" : ""}`} />',
    "collapsed edge class",
  ],
]);

let css = fs.readFileSync("src/client/canvas-groups.css", "utf8");
if (!css.includes(".canvasEdgeCollapsedGroup")) css += '\n.canvasEdgeCollapsedGroup .canvasEdgePath{stroke-width:2.2;opacity:.76}.canvasEdgeCollapsedGroup .edgeRoleButton{font-weight:650}.canvasGroupFrame.collapsed .canvasGroupHeader>span{max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n';
fs.writeFileSync("src/client/canvas-groups.css", css);
