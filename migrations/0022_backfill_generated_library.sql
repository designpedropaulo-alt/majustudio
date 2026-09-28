CREATE TRIGGER IF NOT EXISTS protect_generation_result_r2_cleanup
BEFORE INSERT ON storage_cleanup_queue
WHEN EXISTS (
  SELECT 1
  FROM generation_results gr
  WHERE gr.r2_key = NEW.r2_key
)
BEGIN
  SELECT RAISE(IGNORE);
END;

INSERT OR IGNORE INTO library_assets (
  id,
  name,
  kind,
  identity_variant,
  mime_type,
  size_bytes,
  r2_key,
  created_at,
  identity_role
)
SELECT
  'generation-' || gr.id,
  'Imagem gerada',
  'generated_image',
  NULL,
  gr.mime_type,
  gr.size_bytes,
  gr.r2_key,
  gr.created_at,
  NULL
FROM generation_results gr
WHERE NOT EXISTS (
  SELECT 1
  FROM library_assets la
  WHERE la.r2_key = gr.r2_key
);
