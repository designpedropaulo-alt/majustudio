import fs from "node:fs";
import { describe, expect, it } from "vitest";

const store = fs.readFileSync("src/client/canvas-v42/canvas-v42-store.ts", "utf8");
const adapter = fs.readFileSync("src/client/canvas-v42/canvas-v42-adapter.ts", "utf8");
const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const resources = fs.readFileSync("src/client/canvas-v42/canvas-v42-resources.ts", "utf8");
const exposure = fs.readFileSync("canonical/v42-approved/runtime-exposure.js.txt", "utf8");

describe("isolated v42 persistence", () => {
  it("requires explicit projectId before using real persistence", () => {
    expect(runtime).toContain('const projectId = (params.get("projectId") ?? "").trim()');
    expect(runtime).toContain('if (!projectId)');
    expect(bridge).toContain('if (!projectId.trim()) throw new Error("v42_croqui_project_required")');
  });

  it("uses the canonical Canvas API endpoints", () => {
    expect(store).toContain('fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, { cache: "no-store" })');
    expect(store).toContain('method: "PUT"');
    expect(store).toContain('body: JSON.stringify({ board })');
  });

  it("treats a brand-new project with no persisted board as a valid empty canvas", () => {
    expect(store).toContain("EMPTY_CANVAS_BOARD");
    expect(store).toContain("payload.board == null ? emptyCanvasBoard() : parseCanvasBoard(payload.board)");
    expect(store).toContain('throw new Error("v42_canvas_invalid_board")');
  });

  it("keeps Library and DNA required while Results and References are optional no-store sources", () => {
    expect(resources).toContain('fetchJson<{ assets?: LibraryAsset[] }>(request, "/api/library", "v42_library_load_failed")');
    expect(resources).toContain('fetchJson<{ profile?: DnaProfile }>(request, "/api/dna/maju", "v42_dna_load_failed")');
    expect(resources).toContain("fetchOptionalJson");
    expect(resources).toContain('/api/results?projectId=${encodeURIComponent(normalizedProjectId)}');
    expect(resources).toContain('"/api/references"');
    expect(resources).toContain('request(url, { cache: "no-store" })');
    expect(resources).toContain('if (!response.ok) return fallback');
    expect(runtime).toContain('visual.style.display = hasAssets ? "" : "none"');
    expect(runtime).toContain('clearResourcePanel("Falha ao carregar recursos do projeto")');
    expect(runtime).toContain('api.showToast("Falha ao conectar recursos reais")');
    expect(exposure).toContain("pVisual.replaceChildren()");
  });

  it("merges into the original board instead of replacing unknown data", () => {
    expect(adapter).toContain("mergeV42IntoCanvasBoard");
    expect(adapter).toContain('edge.role === "result"');
    expect(adapter).toContain('node.kind === "result_image"');
    expect(adapter).toContain('node.kind === "result_video"');
    expect(adapter).toContain('node.kind === "result_batch"');
    expect(adapter).toContain('node.kind === "note"');
    expect(adapter).toContain("...template");
  });

  it("keeps the official Canvas snapshot-driven through the croqui bridge", () => {
    expect(bridge).toContain("loadV42Project(this.projectId)");
    expect(bridge).toContain("saveV42Project(this.projectId");
    expect(runtime).toContain("runtime.saveSnapshot");
    expect(runtime).not.toContain("LegacyCanvasPage");
  });

  it("uses the canonical node composer exposed by the approved runtime", () => {
    expect(runtime).toContain("getActiveManualNodeId");
    expect(runtime).toContain("nodeGenerateArrow");
    expect(runtime).toContain("openCanonicalSettings");
  });
});
