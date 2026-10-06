import fs from "node:fs";
import { describe, expect, it } from "vitest";

const exposure = fs.readFileSync("canonical/v42-approved/runtime-exposure.js.txt", "utf8");
const bootstrap = fs.readFileSync("src/client/canvas-v42/croqui/bootstrap.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const dom = fs.readFileSync("src/client/canvas-v42/croqui/dom-adapter.ts", "utf8");
const vite = fs.readFileSync("vite.config.ts", "utf8");
const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");

describe("Canvas v42 approved croqui connected runtime", () => {
  it("materializes the canonical HTML with one shared runtime contract", () => {
    expect(materializer).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(materializer).toContain("runtime-exposure.js.txt");
    expect(materializer).toContain('/assets/croqui-runtime.js?v=${RUNTIME_VERSION}');
    expect(exposure).toContain("window.__V42_CROQUI_API__");
    expect(exposure).toContain("getActiveManualNodeId");
  });

  it("hard-clears built-in sample resources and stale selection through the shared connected exposure", () => {
    expect(exposure).toContain("assets.splice(0,assets.length);");
    expect(exposure).toContain("selected=null;");
    expect(exposure).toContain("list.replaceChildren();");
    expect(exposure).toContain("pTitle.textContent='Carregando recursos reais…';");
    expect(exposure).toContain("clearResourceSelection");
    expect(exposure).toContain("setResourcePreviewVisible(false)");
    expect(exposure).toContain("clearResourceSelection(message='')");
    expect(exposure).not.toContain("Nenhum recurso real disponível");
    expect(exposure).not.toContain("visible[0]||assets[0]");
    expect(exposure).toContain("document.documentElement.classList.remove('v42-resource-boot');");
  });

  it("uses the real runtime bridge for load/save/generation/upload", () => {
    expect(runtime).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(runtime).toContain("runtime.load()");
    expect(runtime).toContain("runtime.saveSnapshot");
    expect(runtime).toContain("runtime.generateImage");
    expect(runtime).toContain("runtime.upload");
    expect(runtime).toContain("runtime.refreshResources()");
    expect(dom).toContain("hydrateCroqui");
    expect(dom).toContain("readCroquiSnapshot");
  });

  it("connects per-node generation, node uploads, refs and real result actions", () => {
    expect(runtime).toContain('document.querySelector(".nodeGenerateArrow")');
    expect(runtime).toContain('mode: "upload" | "refs"');
    expect(runtime).toContain('target.mode === "refs"');
    expect(runtime).toContain('runtime.favorite(result.assetId, true)');
    expect(runtime).toContain('runtime.actOnResult(result, mapped)');
    expect(runtime).toContain('action === "reuse" ? "variation"');
    expect(runtime).toContain('action === "addPrompt" ? "reference"');
  });

  it("bundles exactly one deterministic connected runtime entry with an API-ready bootstrap", () => {
    expect(vite).toContain('"croqui-runtime": "src/client/canvas-v42/croqui/bootstrap.ts"');
    expect(vite).toContain('"assets/croqui-runtime.js"');
    expect(bootstrap).toContain('import("./connected-runtime")');
    expect(bootstrap).toContain("window.__V42_CROQUI_API__");
    expect(vite).not.toContain("live-library-runtime");
  });
});
