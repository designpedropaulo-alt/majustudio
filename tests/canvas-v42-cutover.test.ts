import fs from "node:fs";
import { describe, expect, it } from "vitest";

const main = fs.readFileSync("src/client/main.tsx", "utf8");
const vite = fs.readFileSync("vite.config.ts", "utf8");
const bootstrap = fs.readFileSync("src/client/canvas-v42/croqui/bootstrap.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");

describe("Canvas v42 official cutover", () => {
  it("opens the approved v42 Canvas as the only Studio Canvas runtime", () => {
    expect(main).toContain("function CanvasV42Frame");
    expect(main).toContain('new URL("/canvas-v42-preview.html", window.location.origin)');
    expect(main).toContain('target.searchParams.set("projectId", projectId)');
    expect(main).toContain('target.searchParams.set("embedded", "1")');
    expect(main).toContain("<CanvasV42Frame projectId={activeProject.id} onExit={leaveCanvas} />");
    expect(main).not.toContain("legacyCanvas");
    expect(main).not.toContain("CanvasPage");
    expect(main).not.toContain("window.location.replace(target.toString())");
  });

  it("does not trap a normal root load in the previously opened Canvas", () => {
    expect(main).toContain('if (stored.page === "canvas") {');
    expect(main).toContain('setPage("home")');
    expect(main).toContain('setActiveProject(null)');
  });

  it("ships one canonical connected runtime materialized at build time", () => {
    expect(materializer).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(materializer).toContain('dist/canvas-v42-preview.html');
    expect(materializer).toContain("runtime-exposure.js.txt");
    expect(vite).toContain('"croqui-runtime": "src/client/canvas-v42/croqui/bootstrap.ts"');
    expect(bootstrap).toContain('import("./connected-runtime")');
    expect(bootstrap).toContain("window.__V42_CROQUI_API__");
    expect(vite).not.toContain("live-library-runtime");
    expect(vite).toContain('"assets/croqui-runtime.js"');
  });

  it("wires the approved v42 Back button to the Studio when embedded and keeps standalone fallback", () => {
    expect(runtime).toContain('const embedded = params.get("embedded") === "1"');
    expect(runtime).toContain('window.parent.postMessage({ type: "majustudio:v42-back" }, window.location.origin)');
    expect(main).toContain('event.data?.type !== V42_BACK_MESSAGE');
    expect(runtime).toContain('JSON.stringify({ page: "projects", projectId: null })');
    expect(runtime).toContain('window.location.assign("/")');
  });
});
