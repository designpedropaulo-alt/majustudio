import { EMPTY_CANVAS_BOARD, parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../shared/canvas";

type LibraryAssetRow = {
  id: string;
  name: string;
  mime_type: string;
};

type CanvasRow = { board_json: string };

export function libraryAssetNode(asset: LibraryAssetRow, x: number, y: number): CanvasNode {
  const mediaKind = asset.mime_type.startsWith("video/") ? "video" : "image";
  return {
    id: crypto.randomUUID(),
    kind: "upload",
    x,
    y,
    title: asset.name,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
    assetId: asset.id,
    assetUrl: `/api/library/${asset.id}/content`,
    assetMediaKind: mediaKind,
  };
}

export async function appendLibraryAssetToProjectCanvas(db: D1Database, projectId: string, assetId: string) {
  const project = await db.prepare("SELECT id FROM projects WHERE id=?1").bind(projectId).first<{ id: string }>();
  if (!project) return { error: "project_not_found" as const };

  const asset = await db.prepare("SELECT id,name,mime_type FROM library_assets WHERE id=?1")
    .bind(assetId)
    .first<LibraryAssetRow>();
  if (!asset) return { error: "library_asset_not_found" as const };

  const row = await db.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1")
    .bind(projectId)
    .first<CanvasRow>();
  let board: CanvasBoard = structuredClone(EMPTY_CANVAS_BOARD);
  if (row) {
    try { board = parseCanvasBoard(JSON.parse(row.board_json)) ?? board; }
    catch { board = structuredClone(EMPTY_CANVAS_BOARD); }
  }

  const index = board.nodes.length;
  const col = index % 4;
  const rowIndex = Math.floor(index / 4);
  const node = libraryAssetNode(asset, 120 + col * 240, 120 + rowIndex * 220);
  const next: CanvasBoard = { ...board, nodes: [...board.nodes, node] };
  const now = new Date().toISOString();

  await db.batch([
    db.prepare(
      `INSERT INTO project_canvases(project_id,board_json,version,updated_at) VALUES(?1,?2,2,?3)
       ON CONFLICT(project_id) DO UPDATE SET board_json=excluded.board_json,version=2,updated_at=excluded.updated_at`
    ).bind(projectId, JSON.stringify(next), now),
    db.prepare("UPDATE projects SET updated_at=?1 WHERE id=?2").bind(now, projectId),
  ]);

  return { board: next, node, updatedAt: now };
}
