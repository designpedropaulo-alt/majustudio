import fs from "node:fs";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");

describe("v42 runtime responsibility boundaries", () => {
  it("keeps settings UI out of connected runtime orchestration", () => {
    expect(runtime).toContain('from "./settings-runtime"');
    expect(runtime).toContain("bindRealSettingsControls");
    expect(runtime).toContain("paintCreditEstimates");
    expect(runtime).toContain("hydratePersistedGenerationConfigs");
    expect(runtime).not.toContain("function openCanonicalSettings");
    expect(runtime).not.toContain("function installResponsiveRuntimeStyles");
    expect(runtime).not.toContain("v42CanonicalModelMenu");
    expect(settings).toContain("function openCanonicalSettings");
    expect(settings).toContain("function installResponsiveRuntimeStyles");
  });

  it("limits runtime exposure to canonical adapter overrides, not business click handlers", () => {
    const overrides = [...exposure.matchAll(/^([A-Za-z_$][\w$]*)=function\(/gm)].map((match) => match[1]);
    expect(overrides).toEqual(["filtered", "selectAsset", "render", "createNode"]);
    expect(exposure).not.toContain("addEventListener('click'");
    expect(exposure).not.toContain('addEventListener("click"');
    expect(exposure).toContain("window.__V42_CROQUI_API__");
  });
});
