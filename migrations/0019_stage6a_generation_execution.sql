-- Stage 6A: provider-neutral execution records.
CREATE TABLE IF NOT EXISTS generation_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  preflight_id TEXT NOT NULL REFERENCES generation_preflights(id) ON DELETE RESTRICT,
  source_node_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image','video_replicate','video_animate')),
  status TEXT NOT NULL CHECK (status IN ('queued','running','succeeded','failed')),
  idempotency_key TEXT NOT NULL,
  request_json TEXT NOT NULL,
  provider_key TEXT,
  error_code TEXT,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  UNIQUE(project_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_project_created ON generation_jobs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_preflight ON generation_jobs(preflight_id);

CREATE TABLE IF NOT EXISTS generation_results (
  id TEXT PRIMARY KEY NOT NULL,
  job_id TEXT NOT NULL UNIQUE REFERENCES generation_jobs(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_node_id TEXT NOT NULL,
  result_node_id TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  metadata_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_generation_results_project_created ON generation_results(project_id, created_at DESC);
