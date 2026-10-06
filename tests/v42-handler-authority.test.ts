import fs from "node:fs";
import { describe, expect, it } from "vitest";

const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");

describe("v42 single handler authority", () => {
  it("disables the proven canonical handlers now owned by connected runtime", () => {
    for (const target of ["send", "nodeGenerateArrow", "modeSummary", "nodeSettingsBtn"]) {
      expect(materializer).toContain(`"${target}"`);
    }
    for (const target of ["openCanvas", "addPrompt", "uploadBtn"]) {
      expect(materializer).toContain(`"${target}"`);
    }
    expect(materializer).toContain("v42_runtime_owned_listener_missing");
    expect(materializer).toContain("v42_runtime_owned_onclick_missing");
    expect(materializer).toContain("if(false)");
  });

  it("keeps the real control handlers in connected runtime without propagation interception", () => {
    expect(runtime).toContain('document.getElementById("openCanvas")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("addPrompt")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("send")?.addEventListener("click"');
    expect(runtime).toContain('document.querySelector(".nodeGenerateArrow")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("uploadBtn")?.addEventListener("click"');
    expect(runtime).toContain("bindRealSettingsControls");
    expect(settings).toContain("openCanonicalSettings");
    expect(settings).not.toContain("stopImmediatePropagation()");
  });
});
