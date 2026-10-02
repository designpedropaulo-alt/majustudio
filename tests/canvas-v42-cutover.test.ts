import fs from "node:fs";
import { describe, expect, it } from "vitest";

const main = fs.readFileSync("src/client/main.tsx", "utf8");
const vite = fs.readFileSync("vite.config.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const loader = fs.readFileSync("canvas-v42-preview.html", "utf8");
const publicLoader = fs.readFileSync("public/canvas-v42-preview.html", "utf8");

describe("Canvas v42 official cutover", () => {
  it("opens the approved v42 Canvas by default and preserves the legacy emergency fallback", () => {
    expect(main).toContain('new URL("/canvas-v42-preview.html", window.location.origin)');
    expect(main).toContain('target.searchParams.set("projectId", projectId)');
    expect(main).toContain('get("legacyCanvas") === "1"');
    expect(main).toContain("<CanvasV42Redirect projectId={activeProject.id} />");
    expect(main).toContain("<CanvasPage key={activeProject.id}");
  });

  it("ships the canonical loader verbatim and compiles only the connected runtime", () => {
    expect(publicLoader).toBe(loader);
    expect(publicLoader).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(vite).not.toContain('"canvas-v42-preview":');
    expect(vite).toContain('"croqui-runtime": "src/client/canvas-v42/croqui/connected-runtime.ts"');
    expect(vite).toContain('"assets/croqui-runtime.js"');
  });

  it("wires project chrome and a safe return to Projects", () => {
    expect(runtime).toContain('document.querySelector<HTMLElement>(".project strong")');
    expect(runtime).toContain('button.textContent?.trim() === "Voltar"');
    expect(runtime).toContain('JSON.stringify({ page: "projects", projectId: null })');
    expect(runtime).toContain('window.location.assign("/")');
  });
});
