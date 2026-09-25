ALTER TABLE library_assets
ADD COLUMN identity_role TEXT CHECK (
  identity_role IS NULL OR identity_role IN ('face_close', 'expression_angle', 'full_body', 'back', 'identity_board')
);

UPDATE library_assets
SET identity_role = CASE
  WHEN kind != 'identity' THEN NULL
  WHEN identity_variant = 'identity_board' THEN 'identity_board'
  WHEN identity_variant = 'back' THEN 'back'
  WHEN identity_variant IN ('full_body', 'half_body') THEN 'full_body'
  WHEN identity_variant = 'face' AND (
    LOWER(name) LIKE '%sorriso%'
    OR LOWER(name) LIKE '%olhar%'
    OR LOWER(name) LIKE '%seria%'
    OR LOWER(name) LIKE '%séria%'
    OR LOWER(name) LIKE '%brincalh%'
    OR LOWER(name) LIKE '%lateral%'
    OR LOWER(name) LIKE '%perfil%'
    OR LOWER(name) LIKE '%express%'
  ) THEN 'expression_angle'
  WHEN identity_variant = 'face' THEN 'face_close'
  ELSE NULL
END;

CREATE INDEX idx_library_assets_identity_role
ON library_assets(identity_role);
