-- Stage 6 reset: remove runtime state owned by the abandoned Agent/PoYo generation stack.
-- Historical migrations remain immutable so deployed D1 migration lineage stays valid.

DROP TABLE IF EXISTS canvas_asset_frames;
DROP TABLE IF EXISTS generation_agent_control;
DROP TABLE IF EXISTS generation_boot_heartbeats;
DROP TABLE IF EXISTS generation_agent_heartbeats;
DROP TABLE IF EXISTS generation_items;
DROP TABLE IF EXISTS generation_runs;
