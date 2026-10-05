-- Preserve video duration across generated results and their Library copies.
-- This makes generated video -> Motion Control chainable without re-uploading media.

UPDATE library_assets
SET duration_seconds = COALESCE(
  duration_seconds,
  (
    SELECT COALESCE(
      CAST(json_extract(g.metadata_json, '$.outputDurationSeconds') AS REAL),
      CAST(json_extract(g.metadata_json, '$.animationConfig.durationSeconds') AS REAL),
      CAST(json_extract(g.metadata_json, '$.sourceDurationSeconds') AS REAL)
    )
    FROM generation_results g
    WHERE g.id = library_assets.source_ref
  )
)
WHERE kind = 'video'
  AND source_type = 'generated'
  AND duration_seconds IS NULL;

CREATE TRIGGER IF NOT EXISTS library_generated_video_duration_after_insert
AFTER INSERT ON library_assets
WHEN NEW.kind = 'video'
  AND NEW.source_type = 'generated'
  AND NEW.duration_seconds IS NULL
  AND NEW.source_ref IS NOT NULL
BEGIN
  UPDATE library_assets
  SET duration_seconds = (
    SELECT COALESCE(
      CAST(json_extract(g.metadata_json, '$.outputDurationSeconds') AS REAL),
      CAST(json_extract(g.metadata_json, '$.animationConfig.durationSeconds') AS REAL),
      CAST(json_extract(g.metadata_json, '$.sourceDurationSeconds') AS REAL)
    )
    FROM generation_results g
    WHERE g.id = NEW.source_ref
  )
  WHERE id = NEW.id;
END;
