import fs from "node:fs";
import { describe, expect, it } from "vitest";

const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");

describe("v42 single handler authority", () => {
  it("disables canonical click handlers that are owned by connected runtime", () => {
    for (const target of [
      "send",
      "nodeGenerateArrow",
      "openCanvas",
      "addPrompt",
      "uploadBtn",
      "modeSummary",
      "nodeSettingsBtn",
    ]) {
      expect(materializer).toContain(`"${target}"`);
    }
    expect(materializer).toContain("v42_runtime_owned_click_target_missing");
    expect(materializer).toContain("if(false)");
  });

  it("keeps the real handlers in connected runtime", () => {
    expect(runtime).toContain('document.getElementById("openCanvas")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("addPrompt")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("send")?.addEventListener("click"');
    expect(runtime).toContain('document.querySelector(".nodeGenerateArrow")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("uploadBtn")?.addEventListener("click"');
    expect(runtime).toContain("bindRealSettingsControls");
  });
});
