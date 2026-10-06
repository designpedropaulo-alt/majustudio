import fs from "node:fs";
import path from "node:path";

const roots = ["src", "public", "scripts", "tests", ".github", "vite.config.ts", "wrangler.toml", "index.html"];
const forbidden = [
  ["canvas-v42", /canvas-v42/i],
  ["v42", /\bv42\b/i],
  ["croqui", /\bcroqui\b/i],
  ["CanvasBoard", /\bCanvasBoard\b/],
  ["project_canvases", /\bproject_canvases\b/],
  ["canvas_input_assets", /\bcanvas_input_assets\b/],
  ["canvas_asset_frames", /\bcanvas_asset_frames\b/],
];
const self = path.normalize("scripts/audit-no-legacy-canvas.mjs");
const hits = [];

function scan(file) {
  if (path.normalize(file) === self) return;
  const text = fs.readFileSync(file, "utf8");
  for (const [name, pattern] of forbidden) {
    if (pattern.test(text)) hits.push(`${file}: ${name}`);
  }
}

function walk(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) return scan(target);
  for (const entry of fs.readdirSync(target)) {
    const file = path.join(target, entry);
    const child = fs.statSync(file);
    if (child.isDirectory()) walk(file);
    else if (/\.(?:ts|tsx|js|mjs|cjs|html|css|toml|md)$/.test(entry)) scan(file);
  }
}

for (const root of roots) walk(root);
if (hits.length) {
  console.error("FAIL: legacy Canvas residue detected");
  for (const hit of hits) console.error(` - ${hit}`);
  process.exit(1);
}
console.log("PASS: no legacy Canvas architecture residue");
