-- Stage 6C-6F: result ancestry makes every output reproducible and supports variations.
CREATE TABLE IF NOT EXISTS generation_result_lineage (
  child_result_id TEXT PRIMARY KEY NOT NULL REFERENCES generation_results(id) ON DELETE CASCADE,
  parent_result_id TEXT REFERENCES generation_results(id) ON DELETE SET NULL,
  relation TEXT NOT NULL CHECK (relation IN ('generated','variation','regenerated')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_generation_result_lineage_parent ON generation_result_lineage(parent_result_id, created_at DESC);
