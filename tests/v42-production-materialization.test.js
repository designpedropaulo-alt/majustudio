import fs from "node:fs";
import { describe, expect, it } from "vitest";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");

describe("Canvas v42 production materialization", () => {
  it("materializes the approved Canvas after the Vite build", () => {
    expect(pkg.scripts.build).toBe("vite build && node scripts/materialize-v42-production.mjs");
    expect(materializer).toContain('dist/canvas-v42-preview.html');
    expect(materializer).toContain('gunzipSync');
    expect(materializer).toContain('b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e');
  });

  it("lets the canonical croqui initialize while hiding and then clearing demo resources", () => {
    expect(materializer).toContain('const sampleAssetsSource = `const assets = [');
    expect(materializer).not.toContain('html = html.replace(sampleAssetsSource, "const assets = [];")');
    expect(materializer).toContain('v42-resource-boot');
    expect(materializer).toContain('assets.splice(0,assets.length);');
    expect(materializer).toContain("document.documentElement.classList.remove('v42-resource-boot');");
    expect(materializer).toContain('v42_canonical_init_assets_missing');
    expect(materializer).toContain('v42_demo_assets_not_cleared_after_init');
    expect(materializer).toContain('v42_connected_resource_guard_missing');
  });

  it("removes browser-time bootstrap work from the production artifact", () => {
    expect(materializer).toContain('v42_boot_loader_leaked_into_production');
    expect(materializer).toContain('v42_runtime_source_fetch_leaked_into_production');
    expect(materializer).toContain('window.__V42_CROQUI_API__');
    expect(materializer).toContain('v42-real-resources-20261005-5');
  });
});
