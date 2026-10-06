import fs from "node:fs";
import { describe, expect, it } from "vitest";

const devHtml = fs.readFileSync("public/canvas-v42-preview.html", "utf8");
const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
const bootstrap = fs.readFileSync("src/client/canvas-v42/croqui/bootstrap.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const interactions = fs.readFileSync("src/client/canvas-v42/croqui/resource-interactions.ts", "utf8");
const generation = fs.readFileSync("src/client/canvas-v42/croqui/generation-runtime.ts", "utf8");
const dom = fs.readFileSync("src/client/canvas-v42/croqui/dom-adapter.ts", "utf8");
const vite = fs.readFileSync("vite.config.ts", "utf8");

describe("Canvas v42 approved croqui connected runtime", () => {
  it("keeps the canonical dev loader and one shared runtime contract", () => {
    expect(devHtml).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(devHtml).toContain("/v42-approved/runtime-exposure.js.txt");
    expect(exposure).toContain("window.__V42_CROQUI_API__");
    expect(exposure).toContain("getActiveManualNodeId");
    expect(devHtml).not.toContain("CanvasV42Page");
  });

  it("hard-clears built-in sample resources and stale selection", () => {
    expect(exposure).toContain("assets.splice(0,assets.length);");
    expect(exposure).toContain("selected=null;");
    expect(exposure).toContain("list.replaceChildren();");
    expect(exposure).toContain("clearResourceSelection");
    expect(exposure).not.toContain("visible[0]||assets[0]");
  });

  it("uses the real runtime bridge for load/save/generation/upload", () => {
    expect(runtime).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(runtime).toContain("runtime.load()");
    expect(runtime).toContain("runtime.saveSnapshot");
    expect(generation).toContain("runtime.generateImage");
    expect(interactions).toContain("runtime.upload");
    expect(dom).toContain("hydrateCroqui");
    expect(dom).toContain("readCroquiSnapshot");
  });

  it("bundles exactly one deterministic connected runtime entry", () => {
    expect(vite).toContain('"croqui-runtime": "src/client/canvas-v42/croqui/bootstrap.ts"');
    expect(vite).toContain('"assets/croqui-runtime.js"');
    expect(bootstrap).toContain('import("./connected-runtime")');
    expect(bootstrap).toContain("window.__V42_CROQUI_API__");
  });
});
