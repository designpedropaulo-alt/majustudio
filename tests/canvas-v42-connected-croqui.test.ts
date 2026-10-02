import fs from "node:fs";
import { describe, expect, it } from "vitest";

const html = fs.readFileSync("canvas-v42-preview.html", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const dom = fs.readFileSync("src/client/canvas-v42/croqui/dom-adapter.ts", "utf8");
const vite = fs.readFileSync("vite.v42-preview.config.ts", "utf8");

describe("Canvas v42 approved croqui connected runtime", () => {
  it("keeps the canonical HTML loader and injects runtime hooks without a redraw", () => {
    expect(html).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(html).toContain("window.__V42_CROQUI_API__");
    expect(html).toContain('/assets/croqui-runtime.js');
    expect(html).toContain("if(!window.__V42_CONNECTED__) send.addEventListener");
    expect(html).not.toContain("CanvasV42Page");
  });

  it("uses the real runtime bridge for load/save/generation/upload", () => {
    expect(runtime).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(runtime).toContain("runtime.load()");
    expect(runtime).toContain("runtime.saveSnapshot");
    expect(runtime).toContain("runtime.generateImage");
    expect(runtime).toContain("runtime.upload");
    expect(dom).toContain("hydrateCroqui");
    expect(dom).toContain("readCroquiSnapshot");
  });

  it("bundles the bridge as a dedicated deterministic preview entry", () => {
    expect(vite).toContain('"croqui-runtime": resolve');
    expect(vite).toContain('"assets/croqui-runtime.js"');
  });
});
