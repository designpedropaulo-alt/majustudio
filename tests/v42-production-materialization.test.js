import fs from "node:fs";
import { describe, expect, it } from "vitest";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
const exposure = fs.readFileSync("canonical/v42-approved/runtime-exposure.js.txt", "utf8");

describe("Canvas v42 production materialization", () => {
  it("materializes the approved Canvas after the Vite build", () => {
    expect(pkg.scripts.build).toBe("vite build && node scripts/materialize-v42-production.mjs");
    expect(materializer).toContain('dist/canvas-v42-preview.html');
    expect(materializer).toContain('gunzipSync');
    expect(materializer).toContain('b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e');
  });

  it("boots the canonical croqui with one invisible technical asset, then clears it before real resources render", () => {
    expect(materializer).toContain('const sampleAssetsSource = `const assets = [');
    expect(materializer).toContain('const bootstrapAssetsSource = `const assets = [');
    expect(materializer).toContain("__v42_bootstrap__");
    expect(materializer).toContain('html = html.replace(sampleAssetsSource, bootstrapAssetsSource);');
    expect(materializer).toContain('v42-resource-boot');
    expect(materializer).toContain('runtime-exposure.js.txt');
    expect(exposure).toContain('assets.splice(0,assets.length);');
    expect(exposure).toContain('selected=null;');
    expect(exposure).toContain('clearResourceSelection');
    expect(exposure).not.toContain('visible[0]||assets[0]');
    expect(exposure).toContain("document.documentElement.classList.remove('v42-resource-boot');");
    expect(materializer).toContain('v42_demo_assets_leaked_into_production');
    expect(materializer).toContain('v42_bootstrap_asset_missing');
    expect(materializer).toContain('v42_bootstrap_not_cleared_after_init');
    expect(materializer).toContain('v42_demo_selection_not_cleared_after_init');
    expect(materializer).toContain('v42_empty_category_selection_guard_missing');
    expect(materializer).toContain('v42_connected_resource_guard_missing');
  });

  it("removes browser-time source bootstrap work from production and versions the canonical runtime", () => {
    expect(materializer).toContain('v42_boot_loader_leaked_into_production');
    expect(materializer).toContain('v42_runtime_source_fetch_leaked_into_production');
    expect(exposure).toContain('window.__V42_CROQUI_API__');
    expect(materializer).toContain('dist/assets/croqui-runtime.js');
    expect(materializer).toContain('createHash("sha256").update(runtimeVersionInput)');
    expect(materializer).toContain('digest("hex").slice(0, 16)');
    expect(materializer).not.toContain('v42-runtime-handshake-20261005-1');
    expect(materializer).toContain('getSelectedAsset()');
    expect(materializer).toContain('v42_multi_category_filter_missing');
  });
});
