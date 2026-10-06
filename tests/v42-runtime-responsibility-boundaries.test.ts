import fs from "node:fs";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
const persistence = fs.readFileSync("src/client/canvas-v42/croqui/persistence-runtime.ts", "utf8");
const chrome = fs.readFileSync("src/client/canvas-v42/croqui/project-chrome.ts", "utf8");
const interactions = fs.readFileSync("src/client/canvas-v42/croqui/resource-interactions.ts", "utf8");
const generation = fs.readFileSync("src/client/canvas-v42/croqui/generation-runtime.ts", "utf8");
const resourceState = fs.readFileSync("src/client/canvas-v42/croqui/resource-runtime-state.ts", "utf8");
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

  it("keeps persistence and chrome out of connected runtime orchestration", () => {
    expect(runtime).toContain('from "./persistence-runtime"');
    expect(runtime).toContain('from "./project-chrome"');
    expect(runtime).not.toContain('console.error("v42 autosave", error)');
    expect(runtime).not.toContain('fetch("/api/provider-account"');
    expect(runtime).not.toContain('localStorage.setItem(NAVIGATION_KEY');
    expect(persistence).toContain('console.error("v42 autosave", error)');
    expect(persistence).toContain("majustudio:v42-config-change");
    expect(chrome).toContain('fetch("/api/provider-account", { cache: "no-store" })');
    expect(chrome).toContain("majustudio:v42-back");
  });

  it("keeps resource business actions out of connected runtime orchestration", () => {
    expect(runtime).toContain('from "./resource-interactions"');
    expect(runtime).toContain("bindResourceInteractions");
    expect(runtime).not.toContain("uploadedAssetForCanvas");
    expect(runtime).not.toContain("multiRefGroupRemove");
    expect(runtime).not.toContain('"[data-menu],[data-tool]"');
    expect(interactions).toContain("uploadedAssetForCanvas");
    expect(interactions).toContain("multiRefGroupRemove");
    expect(interactions).toContain('"[data-menu],[data-tool]"');
  });

  it("keeps generation handlers out of connected runtime orchestration", () => {
    expect(runtime).toContain('from "./generation-runtime"');
    expect(runtime).toContain("bindGenerationRuntime");
    expect(runtime).not.toContain('document.getElementById("send")?.addEventListener');
    expect(runtime).not.toContain('document.querySelector(".nodeGenerateArrow")?.addEventListener');
    expect(generation).toContain('document.getElementById("send")?.addEventListener');
    expect(generation).toContain('document.querySelector(".nodeGenerateArrow")?.addEventListener');
    expect(generation).toContain("runtime.generateImage");
    expect(generation).toContain("runtime.generateVideo");
  });

  it("keeps connected runtime as orchestration only", () => {
    expect(runtime).toContain('from "./resource-runtime-state"');
    expect(runtime).toContain("async function start()");
    expect(runtime).not.toContain("function setResourcePanelAvailability");
    expect(runtime).not.toContain("function withCanonicalDnaMedia");
    expect(resourceState).toContain("function setResourcePanelAvailability");
    expect(resourceState).toContain("function withCanonicalDnaMedia");
  });

  it("limits runtime exposure to canonical adapter overrides, not business click handlers", () => {
    const overrides = [...exposure.matchAll(/^([A-Za-z_$][\w$]*)=function\(/gm)].map((match) => match[1]);
    expect(overrides).toEqual(["filtered", "selectAsset", "render", "createNode"]);
    expect(exposure).not.toContain("addEventListener('click'");
    expect(exposure).not.toContain('addEventListener("click"');
    expect(exposure).toContain("window.__V42_CROQUI_API__");
  });
});
