CREATE TABLE storage_cleanup_queue (
  id TEXT PRIMARY KEY NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);

CREATE INDEX idx_storage_cleanup_queue_created
ON storage_cleanup_queue(created_at ASC);
