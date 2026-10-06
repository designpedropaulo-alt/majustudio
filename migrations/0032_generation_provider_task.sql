ALTER TABLE generation_jobs ADD COLUMN provider_task_id TEXT;

CREATE INDEX IF NOT EXISTS idx_generation_jobs_provider_task
ON generation_jobs(provider_task_id);
