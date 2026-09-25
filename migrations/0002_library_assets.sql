CREATE TABLE IF NOT EXISTS library_assets (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('generated_image', 'video', 'identity')),
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_library_assets_created_at
ON library_assets(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_assets_kind
ON library_assets(kind);
