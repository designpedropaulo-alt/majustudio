import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const self = "scripts/audit.mjs";

const forbidden = [
  "maju-studio-v2-db",
  "maju-studio-v2-assets",
  "Maju Studio V2",
  "Maju Studio V3"
];

const ignore = new Set([
  ".git",
  "node_modules",
  "dist",
  ".wrangler"
]);

const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (ignore.has(name)) continue;

    const full = join(dir, name);
    const rel = relative(root, full);
    const stat = statSync(full);

    if (stat.isDirectory()) {
      walk(full);
      continue;
    }

    if (rel === self) continue;

    let text;

    try {
      text = readFileSync(full, "utf8");
    } catch {
      continue;
    }

    for (const token of forbidden) {
      if (text.includes(token)) {
        hits.push(`${rel} -> ${token}`);
      }
    }
  }
}

walk(root);

if (hits.length) {
  console.error(hits.join("\n"));
  process.exit(1);
}

console.log("PASS: audit isolation");
