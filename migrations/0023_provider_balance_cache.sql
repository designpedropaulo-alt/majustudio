CREATE TABLE IF NOT EXISTS provider_balance_cache (
  cache_key TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL,
  credits REAL NOT NULL,
  fetched_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
