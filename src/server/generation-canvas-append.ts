import type { CanvasEdge, CanvasNode } from "../shared/canvas";

/**
 * Appends one generated result node and its result edge directly inside D1.
 * json_insert operates on the latest board_json at write time, so two jobs
 * finishing together cannot overwrite each other's Canvas result.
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
