CREATE TABLE IF NOT EXISTS provider_balance_cooldown (
  cache_key TEXT PRIMARY KEY NOT NULL,
  retry_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
