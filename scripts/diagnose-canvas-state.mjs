import { spawnSync } from "node:child_process";

if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) {
  console.log("SKIP: Canvas recovery outside production deploy");
  process.exit(0);
}

const queries = [
  `UPDATE project_canvases SET board_json = json_set(board_json, '$.viewport.x', -132, '$.viewport.y', 51, '$.viewport.zoom', 0.35), updated_at = datetime('now') WHERE project_id = '7e94d249-c3a9-45ab-a8a2-271f550ee486' AND updated_at = '2026-09-29T19:43:35.781Z' AND json_valid(board_json) = 1 AND json_array_length(json_extract(board_json, '$.nodes')) = 6;`,
  `SELECT p.id, p.name, pc.updated_at, json_array_length(json_extract(pc.board_json, '$.nodes')) AS node_count, json_extract(pc.board_json, '$.viewport.x') AS viewport_x, json_extract(pc.board_json, '$.viewport.y') AS viewport_y, json_extract(pc.board_json, '$.viewport.zoom') AS viewport_zoom FROM projects p JOIN project_canvases pc ON pc.project_id = p.id WHERE p.id = '7e94d249-c3a9-45ab-a8a2-271f550ee486';`,
];

console.log("BEGIN Canvas viewport recovery");
for (const sql of queries) {
  const result = spawnSync("npx", ["wrangler", "d1", "execute", "majustudio-db", "--remote", "--command", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("END Canvas viewport recovery");
