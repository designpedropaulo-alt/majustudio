CREATE TABLE IF NOT EXISTS provider_media_tokens (
  token TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_provider_media_tokens_expires_at
ON provider_media_tokens(expires_at);
