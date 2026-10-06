import fs from "node:fs";
import { describe, expect, it } from "vitest";

const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
const interactions = fs.readFileSync("src/client/canvas-v42/croqui/resource-interactions.ts", "utf8");
const generation = fs.readFileSync("src/client/canvas-v42/croqui/generation-runtime.ts", "utf8");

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
    expect(interactions).toContain('document.getElementById("openCanvas")?.addEventListener("click"');
    expect(interactions).toContain('document.getElementById("addPrompt")?.addEventListener("click"');
    expect(generation).toContain('document.getElementById("send")?.addEventListener("click"');
    expect(generation).toContain('document.querySelector(".nodeGenerateArrow")?.addEventListener("click"');
    expect(interactions).toContain('document.getElementById("uploadBtn")?.addEventListener("click"');
    expect(runtime).toContain("bindRealSettingsControls");
    expect(runtime).toContain("bindResourceInteractions");
    expect(runtime).toContain("bindGenerationRuntime");
    expect(settings).toContain("openCanonicalSettings");
    expect(settings).not.toContain("stopImmediatePropagation()");
  });
});
