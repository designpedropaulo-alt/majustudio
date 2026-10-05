import fs from "node:fs";
import { describe, expect, it } from "vitest";

const preview = fs.readFileSync("src/client/canvas-v42/preview.tsx", "utf8");
const store = fs.readFileSync("src/client/canvas-v42/canvas-v42-store.ts", "utf8");
const adapter = fs.readFileSync("src/client/canvas-v42/canvas-v42-adapter.ts", "utf8");
const page = fs.readFileSync("src/client/canvas-v42/CanvasV42Page.tsx", "utf8");
const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const resources = fs.readFileSync("src/client/canvas-v42/canvas-v42-resources.ts", "utf8");
const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");

describe("isolated v42 persistence", () => {
  it("requires explicit projectId before using real persistence", () => {
    expect(preview).toContain('const projectId = params.get("projectId")?.trim() || ""');
    expect(preview).toContain('if (!projectId) return <CanvasV42ApprovedPreview />');
    expect(preview).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(bridge).toContain("if (!projectId.trim()) throw new Error(\"v42_croqui_project_required\")");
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
    expect(exposure).toContain("previewVisual.replaceChildren()");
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

  it("makes the v42 canvas snapshot-driven without importing the legacy page", () => {
    expect(page).toContain("initialSnapshot?: V42BoardSnapshot | null");
    expect(page).toContain("onSnapshotChange?: (snapshot: V42BoardSnapshot) => void");
    expect(page).not.toContain("LegacyCanvasPage");
    expect(page).not.toContain('from "../CanvasPage"');
  });

  it("opens a node-specific composer for empty image/video nodes", () => {
    expect(page).toContain("openNodeComposer(node)");
    expect(page).toContain("nodeComposer.quantity");
    expect(page).toContain("Clique para configurar");
  });
});
