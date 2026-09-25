ALTER TABLE generation_items ADD COLUMN result_input_asset_id TEXT REFERENCES canvas_input_assets(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_generation_items_result_input_asset
ON generation_items(result_input_asset_id);
