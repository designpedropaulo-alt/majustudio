import type { CanvasEdge, CanvasNode } from "../shared/canvas";

/**
 * Legacy helper kept for backward compatibility with older result-node flows.
 * New image/video generation updates the originating generator node in place.
 */
export function appendGeneratedCanvasResult(
  db: D1Database,
  projectId: string,
  node: CanvasNode,
  edge: CanvasEdge,
  updatedAt: string,
) {
  return db.prepare(
    `UPDATE project_canvases
     SET board_json=json_insert(board_json,'$.nodes[#]',json(?2),'$.edges[#]',json(?3)),
         version=2,
         updated_at=?4
     WHERE project_id=?1`,
  ).bind(projectId, JSON.stringify(node), JSON.stringify(edge), updatedAt);
}

/**
 * Replaces the generator node atomically inside the latest board_json.
 * This prevents generated media from creating a second visual node while
 * preserving any existing incoming/outgoing semantic edges of the generator.
 */
export function replaceGeneratedCanvasSource(
  db: D1Database,
  projectId: string,
  sourceNodeId: string,
  node: CanvasNode,
  updatedAt: string,
) {
  return db.prepare(
    `UPDATE project_canvases
     SET board_json=json_set(
       board_json,
       (SELECT '$.nodes[' || key || ']'
        FROM json_each(board_json,'$.nodes')
        WHERE json_extract(value,'$.id')=?2
        LIMIT 1),
       json(?3)
     ),
     version=2,
     updated_at=?4
     WHERE project_id=?1
       AND EXISTS (
         SELECT 1 FROM json_each(board_json,'$.nodes')
         WHERE json_extract(value,'$.id')=?2
       )`,
  ).bind(projectId, sourceNodeId, JSON.stringify(node), updatedAt);
}
