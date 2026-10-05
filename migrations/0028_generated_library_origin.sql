-- Repair Library provenance for generated media created before source_type/source_ref
-- were written explicitly by the generation pipelines.

-- Link only unambiguous historical Library copies to a generation result using
-- the transaction-shared timestamp + media metadata that both rows received.
UPDATE library_assets
SET
  source_type = 'generated',
  source_ref = (
    SELECT gr.id
    FROM generation_results gr
    WHERE gr.created_at = library_assets.created_at
      AND gr.size_bytes = library_assets.size_bytes
      AND gr.mime_type = library_assets.mime_type
    LIMIT 1
  )
WHERE source_type = 'upload'
  AND (
    SELECT COUNT(*)
    FROM generation_results gr
    WHERE gr.created_at = library_assets.created_at
      AND gr.size_bytes = library_assets.size_bytes
      AND gr.mime_type = library_assets.mime_type
  ) = 1;

-- generated_image is, by schema meaning, always generated output. This also
-- repairs any older row for which a matching generation_result was unavailable.
UPDATE library_assets
SET source_type = 'generated'
WHERE kind = 'generated_image'
  AND source_type <> 'generated';

CREATE INDEX IF NOT EXISTS library_assets_source_ref_idx
ON library_assets(source_type, source_ref);
