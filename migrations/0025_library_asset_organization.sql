ALTER TABLE library_assets
ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1));

ALTER TABLE library_assets
ADD COLUMN source_type TEXT NOT NULL DEFAULT 'upload' CHECK (
  source_type IN ('upload','generated','prepared','identity','unknown')
);

ALTER TABLE library_assets
ADD COLUMN source_ref TEXT;

UPDATE library_assets SET source_type='generated' WHERE kind='generated_image';
UPDATE library_assets SET source_type='prepared' WHERE kind='prepared';
UPDATE library_assets SET source_type='identity' WHERE kind='identity';

CREATE INDEX idx_library_assets_favorite_created_at
ON library_assets(favorite DESC, created_at DESC);

CREATE INDEX idx_library_assets_source_type
ON library_assets(source_type);
