CREATE TABLE IF NOT EXISTS generation_runs (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_node_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image_single','image_batch','video_replicate','video_animate')),
  engine TEXT NOT NULL CHECK (engine IN ('chatgpt','poyo_kling','poyo_seed')),
  status TEXT NOT NULL CHECK (status IN ('pending','claimed','running','completed','partial','failed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  stage TEXT NOT NULL DEFAULT 'Pedido criado',
  request_json TEXT NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 1 CHECK (item_count >= 1),
  completed_count INTEGER NOT NULL DEFAULT 0 CHECK (completed_count >= 0),
  failed_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  estimated_credits REAL,
  actual_credits REAL,
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS generation_items (
  id TEXT PRIMARY KEY NOT NULL,
  run_id TEXT NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending','claimed','running','completed','partial','failed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  stage TEXT NOT NULL DEFAULT 'Na fila',
  request_json TEXT NOT NULL,
  result_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  provider_job_id TEXT,
  estimated_credits REAL,
  actual_credits REAL,
  error_code TEXT,
  error_message TEXT,
  agent_id TEXT,
  claimed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE(run_id, ordinal)
);

CREATE TABLE IF NOT EXISTS generation_agent_heartbeats (
  id TEXT PRIMARY KEY NOT NULL,
  state TEXT NOT NULL,
  detail TEXT,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_generation_runs_project_created
ON generation_runs(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generation_runs_status_created
ON generation_runs(status, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_generation_runs_one_active_per_node
ON generation_runs(project_id, source_node_id)
WHERE status IN ('pending','claimed','running');

CREATE INDEX IF NOT EXISTS idx_generation_items_run_ordinal
ON generation_items(run_id, ordinal ASC);

CREATE INDEX IF NOT EXISTS idx_generation_items_status_created
ON generation_items(status, created_at ASC);
