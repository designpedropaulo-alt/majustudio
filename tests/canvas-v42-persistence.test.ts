import fs from "node:fs";
import { describe, expect, it } from "vitest";

const preview = fs.readFileSync("src/client/canvas-v42/preview.tsx", "utf8");
const store = fs.readFileSync("src/client/canvas-v42/canvas-v42-store.ts", "utf8");
const adapter = fs.readFileSync("src/client/canvas-v42/canvas-v42-adapter.ts", "utf8");
const page = fs.readFileSync("src/client/canvas-v42/CanvasV42Page.tsx", "utf8");
const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");

describe("isolated v42 persistence", () => {
  it("requires explicit projectId before using real persistence", () => {
    expect(preview).toContain('const projectId = params.get("projectId")?.trim() || ""');
    expect(preview).toContain('if (!projectId) return <CanvasV42ApprovedPreview />');
    expect(preview).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(bridge).toContain("if (!projectId.trim()) throw new Error(\"v42_croqui_project_required\")");
  });

  it("uses the canonical Canvas API endpoints", () => {
    expect(store).toContain('fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`)');
    expect(store).toContain('method: "PUT"');
    expect(store).toContain('body: JSON.stringify({ board })');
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
