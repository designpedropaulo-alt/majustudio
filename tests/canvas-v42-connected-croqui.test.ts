import fs from "node:fs";
import { describe, expect, it } from "vitest";

const html = fs.readFileSync("canvas-v42-preview.html", "utf8");
const publicHtml = fs.readFileSync("public/canvas-v42-preview.html", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const dom = fs.readFileSync("src/client/canvas-v42/croqui/dom-adapter.ts", "utf8");
const vite = fs.readFileSync("vite.v42-preview.config.ts", "utf8");

describe("Canvas v42 approved croqui connected runtime", () => {
  it("keeps the canonical HTML loader and injects runtime hooks without a redraw", () => {
    expect(html).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(html).toContain("window.__V42_CROQUI_API__");
    expect(html).toContain('/assets/croqui-runtime.js');
    expect(html).toContain("if(!window.__V42_CONNECTED__) send.addEventListener");
    expect(html).toContain("getActiveManualNodeId");
    expect(html).not.toContain("CanvasV42Page");
  });

  it("hard-clears built-in sample resources before the connected runtime loads", () => {
    for (const loader of [html, publicHtml]) {
      expect(loader).toContain("if(window.__V42_CONNECTED__){");
      expect(loader).toContain("assets.splice(0,assets.length);");
      expect(loader).toContain("selected=null;");
      expect(loader).toContain("list.replaceChildren();");
      expect(loader).toContain("previewTitle.textContent='Carregando recursos reais…';");
      expect(loader).toContain("previewTitle.textContent='Nenhum recurso real disponível';");
    }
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

  it("connects per-node generation, node uploads, refs and real result actions", () => {
    expect(runtime).toContain('document.querySelector(".nodeGenerateArrow")');
    expect(runtime).toContain('mode: "upload" | "refs"');
    expect(runtime).toContain('target.mode === "refs"');
    expect(runtime).toContain('runtime.favorite(result.assetId, true)');
    expect(runtime).toContain('runtime.actOnResult(result, mapped)');
    expect(runtime).toContain('action === "reuse" ? "variation"');
    expect(runtime).toContain('action === "addPrompt" ? "reference"');
  });

  it("bundles the bridge as a dedicated deterministic preview entry", () => {
    expect(vite).toContain('"croqui-runtime": resolve');
    expect(vite).toContain('"assets/croqui-runtime.js"');
  });
});
