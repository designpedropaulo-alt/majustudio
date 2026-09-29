import { spawnSync } from "node:child_process";

if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) {
  console.log("SKIP: Canvas D1 diagnostic outside production deploy");
  process.exit(0);
}

const sql = `
SELECT
  p.id,
  p.name,
  pc.updated_at,
  CASE WHEN pc.board_json IS NULL THEN 0 ELSE length(pc.board_json) END AS board_bytes,
  CASE
    WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL
    ELSE json_array_length(json_extract(pc.board_json, '$.nodes'))
  END AS node_count,
  CASE
    WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL
    ELSE json_array_length(json_extract(pc.board_json, '$.edges'))
  END AS edge_count,
  CASE
    WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL
    ELSE json_extract(pc.board_json, '$.viewport.x')
  END AS viewport_x,
  CASE
    WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL
    ELSE json_extract(pc.board_json, '$.viewport.y')
  END AS viewport_y,
  CASE
    WHEN pc.board_json IS NULL OR json_valid(pc.board_json) = 0 THEN NULL
    ELSE json_extract(pc.board_json, '$.viewport.zoom')
  END AS viewport_zoom
FROM projects p
LEFT JOIN project_canvases pc ON pc.project_id = p.id
ORDER BY COALESCE(pc.updated_at, p.updated_at) DESC
LIMIT 20;
`.replace(/\s+/g, " ").trim();

console.log("BEGIN Canvas D1 diagnostic");
const result = spawnSync("npx", ["wrangler", "d1", "execute", "majustudio-db", "--remote", "--command", sql], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
console.log("END Canvas D1 diagnostic");
if (result.status !== 0) process.exit(result.status ?? 1);
