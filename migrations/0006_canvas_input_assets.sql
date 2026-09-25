CREATE TABLE IF NOT EXISTS canvas_input_assets (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('image','video')),
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  r2_key TEXT NOT NULL UNIQUE,
  duration_seconds REAL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_canvas_input_assets_project_created
ON canvas_input_assets(project_id, created_at DESC);
