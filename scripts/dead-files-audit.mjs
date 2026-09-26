import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";

const root = process.cwd();
const candidates = new Set();
const reachable = new Set();
const extensions = [".ts", ".tsx", ".mjs", ".js"];
const roots = ["src", "scripts/agent"];
const entrypoints = [
  "src/client/main.tsx",
  "src/server/entry.ts",
  "src/provider-media/entry.ts",
  "scripts/agent/boot.mjs",
  "scripts/agent/image-agent.mjs",
  "scripts/agent/macos-service.mjs",
  "scripts/agent/chatgpt-login.mjs",
];
const exempt = new Set(["src/vite-env.d.ts"]);

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full);
      continue;
    }
    if (!extensions.includes(extname(name))) continue;
    const rel = relative(root, full).replaceAll("\\", "/");
    if (!exempt.has(rel)) candidates.add(rel);
  }
}

function resolveImport(fromFile, specifier) {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(root, dirname(fromFile), specifier);
  const attempts = [
    base,
    ...extensions.map((extension) => `${base}${extension}`),
    ...extensions.map((extension) => join(base, `index${extension}`)),
  ];
  for (const attempt of attempts) {
    if (!existsSync(attempt) || statSync(attempt).isDirectory()) continue;
    return relative(root, attempt).replaceAll("\\", "/");
  }
  return null;
}

function visit(file) {
  if (reachable.has(file) || !candidates.has(file)) return;
  reachable.add(file);
  const text = readFileSync(join(root, file), "utf8");
  const importPattern = /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g;
  for (const match of text.matchAll(importPattern)) {
    const target = resolveImport(file, match[1]);
    if (target) visit(target);
  }
}

for (const sourceRoot of roots) walk(join(root, sourceRoot));
for (const entrypoint of entrypoints) visit(entrypoint);

const dead = [...candidates].filter((file) => !reachable.has(file)).sort();
if (dead.length) {
  console.error(`Dead source files:\n${dead.join("\n")}`);
  process.exit(1);
}

console.log(`PASS: dead source files (${reachable.size} reachable)`);
