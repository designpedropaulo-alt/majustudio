PRAGMA defer_foreign_keys = ON;

CREATE TABLE library_assets_v3 (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('generated_image', 'video', 'identity', 'prepared')),
  identity_variant TEXT CHECK (identity_variant IS NULL OR identity_variant IN ('face', 'half_body', 'full_body', 'back', 'identity_board')),
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  identity_role TEXT CHECK (
    identity_role IS NULL OR identity_role IN ('face_close', 'expression_angle', 'full_body', 'back', 'identity_board')
  ),
  CHECK (
    (kind = 'identity' AND identity_variant IS NOT NULL AND identity_role IS NOT NULL)
    OR (kind != 'identity' AND identity_variant IS NULL AND identity_role IS NULL)
  )
);

INSERT INTO library_assets_v3 (
  id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at, identity_role
)
SELECT
  id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at, identity_role
FROM library_assets;

DROP TABLE library_assets;
ALTER TABLE library_assets_v3 RENAME TO library_assets;

CREATE INDEX idx_library_assets_created_at ON library_assets(created_at DESC);
CREATE INDEX idx_library_assets_kind ON library_assets(kind);
CREATE INDEX idx_library_assets_identity_variant ON library_assets(identity_variant);
CREATE INDEX idx_library_assets_identity_role ON library_assets(identity_role);
