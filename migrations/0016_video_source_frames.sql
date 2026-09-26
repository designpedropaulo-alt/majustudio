CREATE TABLE IF NOT EXISTS canvas_asset_frames (
  video_asset_id TEXT PRIMARY KEY NOT NULL REFERENCES canvas_input_assets(id) ON DELETE CASCADE,
  frame_asset_id TEXT NOT NULL UNIQUE REFERENCES canvas_input_assets(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_canvas_asset_frames_frame ON canvas_asset_frames(frame_asset_id);
