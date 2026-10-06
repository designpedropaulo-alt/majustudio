import fs from "node:fs";
import { describe, expect, it } from "vitest";

const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");

describe("v42 single handler authority", () => {
  it("disables canonical handlers owned by connected runtime", () => {
    for (const target of ["send", "nodeGenerateArrow", "modeSummary", "nodeSettingsBtn"]) {
      expect(materializer).toContain(`"${target}"`);
    }
    for (const target of ["openCanvas", "addPrompt", "uploadBtn"]) {
      expect(materializer).toContain(`"${target}"`);
    }
    expect(materializer).toContain("v42_runtime_owned_listener_missing");
    expect(materializer).toContain("v42_runtime_owned_onclick_missing");
    expect(materializer).toContain("v42_quick_actions_block_missing");
    expect(materializer).toContain("v42_simulated_upload_preview_missing");
    expect(materializer).toContain("v42_multiref_fake_controls_missing");
    expect(materializer).toContain("v42_multiref_fake_preview_handler_missing");
  });

  it("keeps real handlers in connected runtime without propagation interception", () => {
    expect(runtime).toContain('document.getElementById("openCanvas")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("addPrompt")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("send")?.addEventListener("click"');
    expect(runtime).toContain('document.querySelector(".nodeGenerateArrow")?.addEventListener("click"');
    expect(runtime).toContain('document.getElementById("uploadBtn")?.addEventListener("click"');
    expect(runtime).toContain("bindRealSettingsControls");
    expect(runtime).not.toContain("stopImmediatePropagation");
  });

  it("routes multiref add/remove through persisted runtime state instead of fake local refs", () => {
    expect(runtime).toContain('target?.closest<HTMLButtonElement>(".multiRefGroupRemove")');
    expect(runtime).toContain('refs: boardNode.refs.filter((_, refIndex) => refIndex !== index)');
    expect(runtime).toContain('!node.classList.contains("hasRefsGroup")');
    expect(runtime).toContain('target?.closest(".multiRefGroupAddCard,.multiRefFloatingAdd,.multiRefAddSolo")');
  });
});
