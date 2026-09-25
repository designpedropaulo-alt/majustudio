PRAGMA defer_foreign_keys = ON;

CREATE TABLE dna_profiles_v2 (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'maju'),
  name TEXT NOT NULL,
  identity_board_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  traits_json TEXT NOT NULL,
  rules_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO dna_profiles_v2 (id, name, identity_board_asset_id, traits_json, rules_json, updated_at)
SELECT id, name, NULL, traits_json, rules_json, updated_at
FROM dna_profiles;

CREATE TABLE dna_authority_legacy AS
SELECT id AS profile_id, face_asset_id, half_body_asset_id, full_body_asset_id, back_asset_id
FROM dna_profiles;

DROP TABLE dna_profiles;
ALTER TABLE dna_profiles_v2 RENAME TO dna_profiles;

CREATE TABLE dna_authority_assets (
  profile_id TEXT NOT NULL REFERENCES dna_profiles(id) ON DELETE CASCADE,
  group_key TEXT NOT NULL CHECK (group_key IN ('face_close', 'expression_angle', 'full_body', 'back')),
  asset_id TEXT NOT NULL REFERENCES library_assets(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, group_key, asset_id)
);

CREATE INDEX idx_dna_authority_assets_profile_group
ON dna_authority_assets(profile_id, group_key, sort_order);

INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT profile_id, 'face_close', face_asset_id, 0, datetime('now')
FROM dna_authority_legacy
WHERE face_asset_id IS NOT NULL;

INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT profile_id, 'full_body', full_body_asset_id, 0, datetime('now')
FROM dna_authority_legacy
WHERE full_body_asset_id IS NOT NULL;

INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT profile_id, 'full_body', half_body_asset_id, 1, datetime('now')
FROM dna_authority_legacy
WHERE half_body_asset_id IS NOT NULL;

INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT profile_id, 'back', back_asset_id, 0, datetime('now')
FROM dna_authority_legacy
WHERE back_asset_id IS NOT NULL;

DROP TABLE dna_authority_legacy;
