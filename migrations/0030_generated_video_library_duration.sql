-- Keep generated Library videos usable as Motion sources after result -> Library projection.
UPDATE library_assets
SET duration_seconds = (
  SELECT CAST(json_extract(gr.metadata_json, '$.outputDurationSeconds') AS REAL)
  FROM generation_results gr
  WHERE gr.id = library_assets.source_ref
)
WHERE kind = 'video'
  AND source_type = 'generated'
  AND duration_seconds IS NULL
  AND source_ref IS NOT NULL;

DROP TRIGGER IF EXISTS trg_library_generated_video_duration;
CREATE TRIGGER trg_library_generated_video_duration
AFTER INSERT ON library_assets
WHEN NEW.kind = 'video'
  AND NEW.source_type = 'generated'
  AND NEW.source_ref IS NOT NULL
  AND NEW.duration_seconds IS NULL
BEGIN
  UPDATE library_assets
  SET duration_seconds = (
    SELECT CAST(json_extract(metadata_json, '$.outputDurationSeconds') AS REAL)
    FROM generation_results
    WHERE id = NEW.source_ref
  )
  WHERE id = NEW.id;
END;
