-- Stage 6 V1 provider-neutral foundation.
-- Restores Canvas video-frame metadata mistakenly removed during the Stage 6 reset
-- and adds an auditable, provider-independent generation preflight snapshot.

CREATE TABLE IF NOT EXISTS canvas_asset_frames (
  video_asset_id TEXT PRIMARY KEY NOT NULL REFERENCES canvas_input_assets(id) ON DELETE CASCADE,
  frame_asset_id TEXT NOT NULL UNIQUE REFERENCES canvas_input_assets(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_canvas_asset_frames_frame
ON canvas_asset_frames(frame_asset_id);

CREATE TABLE IF NOT EXISTS generation_preflights (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_node_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image','video_replicate','video_animate')),
  ready INTEGER NOT NULL CHECK (ready IN (0,1)),
  snapshot_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_generation_preflights_project_created
ON generation_preflights(project_id, created_at DESC);
