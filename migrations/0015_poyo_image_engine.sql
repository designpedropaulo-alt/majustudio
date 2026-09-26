PRAGMA defer_foreign_keys = ON;

CREATE TABLE generation_runs_v3 (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_node_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image_single','image_batch','video_replicate','video_animate')),
  engine TEXT NOT NULL CHECK (engine IN ('chatgpt','poyo_image','poyo_kling','poyo_seed')),
  status TEXT NOT NULL CHECK (status IN ('pending','claimed','running','completed','partial','failed','cancelled')),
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

INSERT INTO generation_runs_v3 (
  id,project_id,source_node_id,kind,engine,status,progress,stage,request_json,item_count,
  completed_count,failed_count,estimated_credits,actual_credits,error_code,error_message,
  created_at,updated_at,completed_at
)
SELECT
  id,project_id,source_node_id,kind,engine,status,progress,stage,request_json,item_count,
  completed_count,failed_count,estimated_credits,actual_credits,error_code,error_message,
  created_at,updated_at,completed_at
FROM generation_runs;

CREATE TABLE generation_items_v3 (
  id TEXT PRIMARY KEY NOT NULL,
  run_id TEXT NOT NULL REFERENCES generation_runs_v3(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending','claimed','running','completed','partial','failed','cancelled')),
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
  result_input_asset_id TEXT REFERENCES canvas_input_assets(id) ON DELETE SET NULL,
  UNIQUE(run_id, ordinal)
);

INSERT INTO generation_items_v3 (
  id,run_id,ordinal,status,progress,stage,request_json,result_asset_id,provider_job_id,
  estimated_credits,actual_credits,error_code,error_message,agent_id,claimed_at,
  created_at,updated_at,completed_at,result_input_asset_id
)
SELECT
  id,run_id,ordinal,status,progress,stage,request_json,result_asset_id,provider_job_id,
  estimated_credits,actual_credits,error_code,error_message,agent_id,claimed_at,
  created_at,updated_at,completed_at,result_input_asset_id
FROM generation_items;

DROP TABLE generation_items;
DROP TABLE generation_runs;
ALTER TABLE generation_runs_v3 RENAME TO generation_runs;
ALTER TABLE generation_items_v3 RENAME TO generation_items;

CREATE INDEX idx_generation_runs_project_created ON generation_runs(project_id, created_at DESC);
CREATE INDEX idx_generation_runs_status_created ON generation_runs(status, created_at ASC);
CREATE UNIQUE INDEX idx_generation_runs_one_active_per_node ON generation_runs(project_id, source_node_id) WHERE status IN ('pending','claimed','running');
CREATE INDEX idx_generation_items_run_ordinal ON generation_items(run_id, ordinal ASC);
CREATE INDEX idx_generation_items_status_created ON generation_items(status, created_at ASC);
CREATE INDEX idx_generation_items_result_input_asset ON generation_items(result_input_asset_id);

CREATE TRIGGER generation_items_cancelled_terminal
BEFORE UPDATE ON generation_items
WHEN OLD.status='cancelled' AND NEW.status<>'cancelled'
BEGIN
  SELECT RAISE(IGNORE);
END;

CREATE TRIGGER generation_runs_cancelled_terminal
BEFORE UPDATE ON generation_runs
WHEN OLD.status='cancelled' AND NEW.status<>'cancelled'
BEGIN
  SELECT RAISE(IGNORE);
END;
