import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const forbiddenPaths = [
  "src/client/canvas-v42/CanvasV42Page.tsx",
  "src/client/canvas-v42/preview.tsx",
  "src/client/canvas-v42/approved/CanvasV42ApprovedPreview.tsx",
  "canvas-v42-preview.html",
  "public/canvas-v42-preview.html",
  "public/v42-approved",
  ".github/workflows/v42-preview.yml",
  "vite.v42-preview.config.ts",
  "wrangler.v42-preview.toml",
];

const problems = [];
for (const path of forbiddenPaths) {
  if (existsSync(path)) problems.push(`obsolete path restored: ${path}`);
}

const sourceFiles = [];
function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    if (entry.isDirectory()) walk(path);
    else if (/\.(?:ts|tsx|js|mjs)$/.test(entry.name)) sourceFiles.push(path);
  }
}
walk("src");

for (const path of sourceFiles) {
  const text = readFileSync(path, "utf8");
  if (/MockImageProvider|mock-image-v1/.test(text)) {
    problems.push(`mock generation provider restored in source: ${path}`);
  }
}

const index = readFileSync("src/server/index.ts", "utf8");
if (index.includes('app.get("/api/dna/maju/history"')) {
  problems.push("duplicate legacy DNA history route restored in src/server/index.ts");
}

const migrations = readdirSync("migrations").filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
const byPrefix = new Map();
for (const name of migrations) {
  const prefix = name.slice(0, 4);
  const list = byPrefix.get(prefix) ?? [];
  list.push(name);
  byPrefix.set(prefix, list);
}
const grandfathered = new Map([
  ["0015", ["0015_library_prepared_kind.sql", "0015_stage6a_generation_execution.sql"]],
  ["0016", ["0016_stage6b_generation_provenance.sql", "0016_stage6b_provider_gate.sql"]],
  ["0030", ["0030_creation_intelligence.sql", "0030_source_video_duration.sql"]],
]);
for (const [prefix, names] of byPrefix) {
  if (names.length < 2) continue;
  const allowed = grandfathered.get(prefix) ?? [];
  if (JSON.stringify(names) !== JSON.stringify(allowed)) {
    problems.push(`migration prefix collision ${prefix}: ${names.join(", ")}`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

console.log("PASS: architecture cleanup guard");
