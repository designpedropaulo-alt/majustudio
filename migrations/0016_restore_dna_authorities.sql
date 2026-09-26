-- Repair DNA authority links that could be removed by the original 0015 table rebuild.
-- Prefer the latest historical DNA snapshot that still contains visual authorities;
-- fall back to identity_role metadata only when a group has no recoverable history.

WITH latest_snapshot AS (
  SELECT snapshot_json
  FROM dna_profile_history
  WHERE profile_id = 'maju'
    AND (
      COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.face_close')), 0) > 0 OR
      COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.expression_angle')), 0) > 0 OR
      COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.full_body')), 0) > 0 OR
      COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.back')), 0) > 0 OR
      json_extract(snapshot_json, '$.identityBoard.id') IS NOT NULL
    )
  ORDER BY created_at DESC
  LIMIT 1
)
INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT 'maju', 'face_close', json_extract(j.value, '$.id'), CAST(j.key AS INTEGER), datetime('now')
FROM latest_snapshot, json_each(json_extract(latest_snapshot.snapshot_json, '$.authorities.face_close')) AS j
JOIN library_assets la ON la.id = json_extract(j.value, '$.id')
WHERE la.kind = 'identity';

WITH latest_snapshot AS (
  SELECT snapshot_json
  FROM dna_profile_history
  WHERE profile_id = 'maju'
    AND COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.expression_angle')), 0) > 0
  ORDER BY created_at DESC
  LIMIT 1
)
INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT 'maju', 'expression_angle', json_extract(j.value, '$.id'), CAST(j.key AS INTEGER), datetime('now')
FROM latest_snapshot, json_each(json_extract(latest_snapshot.snapshot_json, '$.authorities.expression_angle')) AS j
JOIN library_assets la ON la.id = json_extract(j.value, '$.id')
WHERE la.kind = 'identity';

WITH latest_snapshot AS (
  SELECT snapshot_json
  FROM dna_profile_history
  WHERE profile_id = 'maju'
    AND COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.full_body')), 0) > 0
  ORDER BY created_at DESC
  LIMIT 1
)
INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT 'maju', 'full_body', json_extract(j.value, '$.id'), CAST(j.key AS INTEGER), datetime('now')
FROM latest_snapshot, json_each(json_extract(latest_snapshot.snapshot_json, '$.authorities.full_body')) AS j
JOIN library_assets la ON la.id = json_extract(j.value, '$.id')
WHERE la.kind = 'identity';

WITH latest_snapshot AS (
  SELECT snapshot_json
  FROM dna_profile_history
  WHERE profile_id = 'maju'
    AND COALESCE(json_array_length(json_extract(snapshot_json, '$.authorities.back')), 0) > 0
  ORDER BY created_at DESC
  LIMIT 1
)
INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT 'maju', 'back', json_extract(j.value, '$.id'), CAST(j.key AS INTEGER), datetime('now')
FROM latest_snapshot, json_each(json_extract(latest_snapshot.snapshot_json, '$.authorities.back')) AS j
JOIN library_assets la ON la.id = json_extract(j.value, '$.id')
WHERE la.kind = 'identity';

-- Fallback per empty group: recover from the persisted role on the identity assets.
INSERT OR IGNORE INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
SELECT
  'maju',
  la.identity_role,
  la.id,
  ROW_NUMBER() OVER (PARTITION BY la.identity_role ORDER BY la.created_at ASC, la.id ASC) - 1,
  datetime('now')
FROM library_assets la
WHERE la.kind = 'identity'
  AND la.identity_role IN ('face_close', 'expression_angle', 'full_body', 'back')
  AND NOT EXISTS (
    SELECT 1 FROM dna_authority_assets daa
    WHERE daa.profile_id = 'maju' AND daa.group_key = la.identity_role
  );

-- Restore Identity Board from history first, then from the newest matching identity asset.
UPDATE dna_profiles
SET identity_board_asset_id = COALESCE(
  (
    SELECT json_extract(h.snapshot_json, '$.identityBoard.id')
    FROM dna_profile_history h
    JOIN library_assets la ON la.id = json_extract(h.snapshot_json, '$.identityBoard.id')
    WHERE h.profile_id = 'maju'
      AND la.kind = 'identity'
      AND la.identity_role = 'identity_board'
    ORDER BY h.created_at DESC
    LIMIT 1
  ),
  (
    SELECT la.id
    FROM library_assets la
    WHERE la.kind = 'identity' AND la.identity_role = 'identity_board'
    ORDER BY la.created_at DESC, la.id DESC
    LIMIT 1
  )
)
WHERE id = 'maju'
  AND (
    identity_board_asset_id IS NULL OR
    NOT EXISTS (SELECT 1 FROM library_assets la WHERE la.id = dna_profiles.identity_board_asset_id)
  );
