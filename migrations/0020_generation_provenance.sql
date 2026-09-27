-- Stage 6B-6F metadata foundation: reproducibility and provider-neutral provenance.
CREATE TABLE IF NOT EXISTS generation_provenance (
  result_id TEXT PRIMARY KEY NOT NULL REFERENCES generation_results(id) ON DELETE CASCADE,
  request_json TEXT NOT NULL,
  preflight_json TEXT NOT NULL,
  dna_json TEXT,
  references_json TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  provider_model TEXT,
  parameters_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_generation_provenance_provider ON generation_provenance(provider_key, created_at DESC);
