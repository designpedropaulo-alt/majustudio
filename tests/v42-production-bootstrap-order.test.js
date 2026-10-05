import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("Canvas v42 production bootstrap order", () => {
  it("keeps canonical assets alive for initialization, then clears them before connected runtime starts", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v42-materialized-"));
    const output = path.join(dir, "canvas-v42-preview.html");
    try {
      execFileSync(process.execPath, ["scripts/materialize-v42-production.mjs", output], { stdio: "pipe" });
      const html = fs.readFileSync(output, "utf8");
      const assetsIndex = html.indexOf("const assets = [");
      const mainScriptCloseIndex = html.indexOf("</script>", assetsIndex);
      const clearIndex = html.indexOf("assets.splice(0,assets.length);");
      const apiIndex = html.indexOf("window.__V42_CROQUI_API__");
      const runtimeIndex = html.indexOf('/assets/croqui-runtime.js?v=');

      expect(assetsIndex).toBeGreaterThanOrEqual(0);
      expect(mainScriptCloseIndex).toBeGreaterThan(assetsIndex);
      expect(clearIndex).toBeGreaterThan(mainScriptCloseIndex);
      expect(apiIndex).toBeGreaterThan(clearIndex);
      expect(runtimeIndex).toBeGreaterThan(apiIndex);
      expect(html).not.toContain("Carregando croqui v42 aprovado…");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
