CREATE TABLE IF NOT EXISTS library_assets (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('generated_image', 'video', 'identity')),
  identity_variant TEXT CHECK (identity_variant IS NULL OR identity_variant IN ('face', 'half_body', 'full_body', 'back')),
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  CHECK (
    (kind = 'identity' AND identity_variant IS NOT NULL)
    OR (kind != 'identity' AND identity_variant IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_library_assets_created_at
ON library_assets(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_assets_kind
ON library_assets(kind);

CREATE INDEX IF NOT EXISTS idx_library_assets_identity_variant
ON library_assets(identity_variant);
