ALTER TABLE reference_profiles ADD COLUMN avatar_url TEXT;
ALTER TABLE reference_profiles ADD COLUMN bio TEXT;
ALTER TABLE reference_profiles ADD COLUMN followers_count INTEGER;
ALTER TABLE reference_profiles ADD COLUMN metadata_status TEXT NOT NULL DEFAULT 'fallback';
