CREATE TABLE IF NOT EXISTS project_canvases (
  project_id TEXT PRIMARY KEY NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  board_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS image_generation_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_node_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'claimed', 'running', 'completed', 'failed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  stage TEXT NOT NULL DEFAULT 'Pedido criado',
  request_json TEXT NOT NULL,
  result_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  error_code TEXT,
  error_message TEXT,
  agent_id TEXT,
  claimed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS image_agent_heartbeats (
  id TEXT PRIMARY KEY NOT NULL,
  state TEXT NOT NULL,
  detail TEXT,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_image_generation_jobs_project_created
ON image_generation_jobs(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_image_generation_jobs_status_created
ON image_generation_jobs(status, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_image_generation_jobs_one_active_per_node
ON image_generation_jobs(project_id, source_node_id)
WHERE status IN ('pending', 'claimed', 'running');
