CREATE TABLE IF NOT EXISTS project_workspaces (
  project_id TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  snapshot_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_workspaces_updated_at
ON project_workspaces(updated_at DESC);
