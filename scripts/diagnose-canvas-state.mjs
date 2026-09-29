import { spawnSync } from "node:child_process";

if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) {
  console.log("SKIP: Canvas D1 diagnostic outside production deploy");
  process.exit(0);
}

const queries = [
  `SELECT p.id, p.name, pc.updated_at, CASE WHEN pc.board_json IS NULL THEN 0 ELSE length(pc.board_json) END AS board_bytes, CASE WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL ELSE json_array_length(json_extract(pc.board_json, '$.nodes')) END AS node_count, CASE WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL ELSE json_array_length(json_extract(pc.board_json, '$.edges')) END AS edge_count, CASE WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL ELSE json_extract(pc.board_json, '$.viewport.x') END AS viewport_x, CASE WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL ELSE json_extract(pc.board_json, '$.viewport.y') END AS viewport_y, CASE WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL ELSE json_extract(pc.board_json, '$.viewport.zoom') END AS viewport_zoom FROM projects p LEFT JOIN project_canvases pc ON pc.project_id = p.id ORDER BY COALESCE(pc.updated_at, p.updated_at) DESC LIMIT 20;`,
  `WITH recent AS (SELECT p.id, p.name, pc.board_json FROM projects p JOIN project_canvases pc ON pc.project_id = p.id WHERE json_valid(pc.board_json) = 1 ORDER BY pc.updated_at DESC LIMIT 1) SELECT recent.id AS project_id, recent.name AS project_name, node.key AS node_index, json_extract(node.value, '$.kind') AS kind, json_type(node.value, '$.imageGenerationConfig') AS image_config_type, json_extract(node.value, '$.imageGenerationConfig.model') AS image_model, json_extract(node.value, '$.imageGenerationConfig.quality') AS image_quality, json_extract(node.value, '$.imageGenerationConfig.resolution') AS image_resolution, json_extract(node.value, '$.imageGenerationConfig.aspectRatio') AS image_ratio, json_type(node.value, '$.videoGenerationConfig') AS video_config_type, json_type(node.value, '$.imageAnimationConfig') AS animation_config_type FROM recent, json_each(json_extract(recent.board_json, '$.nodes')) AS node ORDER BY node.key;`,
];

console.log("BEGIN Canvas D1 diagnostic");
for (const sql of queries) {
  const result = spawnSync("npx", ["wrangler", "d1", "execute", "majustudio-db", "--remote", "--command", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("END Canvas D1 diagnostic");
