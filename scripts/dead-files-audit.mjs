import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";

const root = process.cwd();
const sourceCandidates = new Set();
const sourceReachable = new Set();
const sourceExtensions = [".ts", ".tsx", ".mjs", ".js"];
const sourceRoots = ["src"];
const entrypoints = [
  "src/client/main.tsx",
  "src/client/canvas-image-viewer.ts",
  "src/client/canvas-v42/croqui/bootstrap.ts",
  "src/server/entry.ts",
];
const sourceExempt = new Set(["src/vite-env.d.ts"]);

function walk(dir, onFile) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, onFile);
      continue;
    }
    onFile(full);
  }
}

function relPath(full) {
  return relative(root, full).replaceAll("\\", "/");
}

function resolveImport(fromFile, specifier, extensions = sourceExtensions) {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(root, dirname(fromFile), specifier);
  const attempts = [
    base,
    ...extensions.map((extension) => `${base}${extension}`),
    ...extensions.map((extension) => join(base, `index${extension}`)),
  ];
  for (const attempt of attempts) {
    if (!existsSync(attempt) || statSync(attempt).isDirectory()) continue;
    return relPath(attempt);
  }
  return null;
}

for (const sourceRoot of sourceRoots) {
  walk(join(root, sourceRoot), (full) => {
    if (!sourceExtensions.includes(extname(full))) return;
    const rel = relPath(full);
    if (!sourceExempt.has(rel)) sourceCandidates.add(rel);
  });
}

function visitSource(file) {
  if (sourceReachable.has(file) || !sourceCandidates.has(file)) return;
  sourceReachable.add(file);
  const text = readFileSync(join(root, file), "utf8");
  const importPatterns = [
    /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const importPattern of importPatterns) {
    for (const match of text.matchAll(importPattern)) {
      const target = resolveImport(file, match[1]);
      if (target) visitSource(target);
    }
  }
}

for (const entrypoint of entrypoints) visitSource(entrypoint);

const deadSource = [...sourceCandidates].filter((file) => !sourceReachable.has(file)).sort();
if (deadSource.length) {
  console.error(`Dead source files:\n${deadSource.join("\n")}`);
  process.exit(1);
}

const cssCandidates = new Set();
walk(join(root, "src", "client"), (full) => {
  if (extname(full) === ".css") cssCandidates.add(relPath(full));
});

const cssReachable = new Set();
function visitCss(file) {
  if (cssReachable.has(file) || !cssCandidates.has(file)) return;
  cssReachable.add(file);
  const text = readFileSync(join(root, file), "utf8");
  const importPattern = /@import\s+(?:url\()?\s*["']([^"']+\.css)["']\s*\)?[^;]*;/g;
  for (const match of text.matchAll(importPattern)) {
    const target = resolveImport(file, match[1], [".css"]);
    if (target) visitCss(target);
  }
}

for (const file of sourceReachable) {
  const text = readFileSync(join(root, file), "utf8");
  const importPattern = /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+\.css)["']/g;
  for (const match of text.matchAll(importPattern)) {
    const target = resolveImport(file, match[1], [".css"]);
    if (target) visitCss(target);
  }
}

const indexHtml = readFileSync(join(root, "index.html"), "utf8");
const previewHtmlPath = join(root, "canvas-v42-preview.html");
const previewHtml = existsSync(previewHtmlPath) ? readFileSync(previewHtmlPath, "utf8") : "";
for (const css of cssCandidates) {
  if (indexHtml.includes(`/${css}`) || previewHtml.includes(`/${css}`)) visitCss(css);
}

const deadCss = [...cssCandidates].filter((file) => !cssReachable.has(file)).sort();
if (deadCss.length) {
  console.error(`Dead client CSS files:\n${deadCss.join("\n")}`);
  process.exit(1);
}

const publicCandidates = new Set();
walk(join(root, "public"), (full) => publicCandidates.add(relPath(full)));
const publicReachable = new Set();
const referenceTexts = [
  indexHtml,
  previewHtml,
  readFileSync(join(root, "scripts/materialize-v42-production.mjs"), "utf8"),
];
for (const file of sourceReachable) referenceTexts.push(readFileSync(join(root, file), "utf8"));
for (const file of cssReachable) referenceTexts.push(readFileSync(join(root, file), "utf8"));

let changed = true;
while (changed) {
  changed = false;
  const haystack = referenceTexts.join("\n");
  for (const file of publicCandidates) {
    if (publicReachable.has(file)) continue;
    const publicUrl = `/${file.replace(/^public\//, "")}`;
    if (!haystack.includes(publicUrl) && !haystack.includes(file)) continue;
    publicReachable.add(file);
    changed = true;
    const extension = extname(file);
    if ([".css", ".js", ".svg", ".html"].includes(extension)) {
      referenceTexts.push(readFileSync(join(root, file), "utf8"));
    }
  }
}

const deadPublic = [...publicCandidates].filter((file) => !publicReachable.has(file)).sort();
if (deadPublic.length) {
  console.error(`Dead public assets:\n${deadPublic.join("\n")}`);
  process.exit(1);
}

console.log(`PASS: dead files (${sourceReachable.size} source, ${cssReachable.size} CSS, ${publicReachable.size} public assets reachable)`);
