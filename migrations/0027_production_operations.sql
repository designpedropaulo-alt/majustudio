CREATE TABLE IF NOT EXISTS studio_credit_usage (
  id TEXT PRIMARY KEY NOT NULL,
  result_id TEXT NOT NULL UNIQUE REFERENCES generation_results(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES generation_jobs(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  provider_key TEXT,
  estimated_credits REAL,
  actual_credits REAL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_studio_credit_usage_created
ON studio_credit_usage(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_studio_credit_usage_project
ON studio_credit_usage(project_id, created_at DESC);

INSERT OR IGNORE INTO studio_credit_usage(id,result_id,job_id,project_id,provider_key,estimated_credits,actual_credits,created_at)
SELECT
  'usage-' || r.id,
  r.id,
  r.job_id,
  r.project_id,
  j.provider_key,
  CAST(json_extract(r.metadata_json,'$.estimatedCredits') AS REAL),
  CAST(json_extract(r.metadata_json,'$.actualCredits') AS REAL),
  r.created_at
FROM generation_results r
JOIN generation_jobs j ON j.id=r.job_id;

CREATE TRIGGER IF NOT EXISTS record_generation_credit_usage
AFTER INSERT ON generation_results
BEGIN
  INSERT OR IGNORE INTO studio_credit_usage(id,result_id,job_id,project_id,provider_key,estimated_credits,actual_credits,created_at)
  SELECT
    'usage-' || NEW.id,
    NEW.id,
    NEW.job_id,
    NEW.project_id,
    j.provider_key,
    CAST(json_extract(NEW.metadata_json,'$.estimatedCredits') AS REAL),
    CAST(json_extract(NEW.metadata_json,'$.actualCredits') AS REAL),
    NEW.created_at
  FROM generation_jobs j WHERE j.id=NEW.job_id;
END;

CREATE TABLE IF NOT EXISTS studio_operation_events (
  id TEXT PRIMARY KEY NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info','warning','error')),
  area TEXT NOT NULL,
  code TEXT NOT NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  job_id TEXT REFERENCES generation_jobs(id) ON DELETE SET NULL,
  message TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_studio_operation_events_created
ON studio_operation_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_studio_operation_events_severity
ON studio_operation_events(severity, created_at DESC);

CREATE TRIGGER IF NOT EXISTS audit_generation_failure
AFTER UPDATE OF status ON generation_jobs
WHEN NEW.status='failed' AND OLD.status<>NEW.status
BEGIN
  INSERT INTO studio_operation_events(id,severity,area,code,project_id,job_id,message,metadata_json,created_at)
  VALUES('job-failed-' || NEW.id,'error','generation',COALESCE(NEW.error_code,'generation_failed'),NEW.project_id,NEW.id,NEW.error_code,'{}',COALESCE(NEW.finished_at,datetime('now')));
END;

CREATE TRIGGER IF NOT EXISTS audit_generation_success
AFTER UPDATE OF status ON generation_jobs
WHEN NEW.status='succeeded' AND OLD.status<>NEW.status
BEGIN
  INSERT INTO studio_operation_events(id,severity,area,code,project_id,job_id,message,metadata_json,created_at)
  VALUES('job-succeeded-' || NEW.id,'info','generation','generation_succeeded',NEW.project_id,NEW.id,NULL,'{}',COALESCE(NEW.finished_at,datetime('now')));
END;

ALTER TABLE generation_jobs
ADD COLUMN cancel_requested INTEGER NOT NULL DEFAULT 0 CHECK (cancel_requested IN (0,1));

CREATE INDEX IF NOT EXISTS idx_generation_jobs_cancel_requested
ON generation_jobs(cancel_requested, status, created_at DESC);
