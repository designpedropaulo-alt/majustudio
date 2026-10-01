CREATE TABLE IF NOT EXISTS reference_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  handle TEXT,
  platform TEXT NOT NULL CHECK (platform IN ('tiktok','instagram','youtube','other')),
  category TEXT NOT NULL DEFAULT 'lifestyle',
  profile_url TEXT,
  favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reference_profiles_favorite_updated
ON reference_profiles(favorite DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reference_profiles_category
ON reference_profiles(category, updated_at DESC);

CREATE TABLE IF NOT EXISTS reference_profile_assets (
  profile_id TEXT NOT NULL REFERENCES reference_profiles(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES library_assets(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY(profile_id, asset_id)
);

CREATE INDEX IF NOT EXISTS idx_reference_profile_assets_profile
ON reference_profile_assets(profile_id, sort_order ASC, created_at ASC);

ALTER TABLE generation_results
ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1));

CREATE INDEX IF NOT EXISTS idx_generation_results_favorite_created
ON generation_results(favorite DESC, created_at DESC);
