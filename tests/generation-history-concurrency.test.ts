import fs from "node:fs";
import { describe, expect, it } from "vitest";

const entry = fs.readFileSync("src/server/entry.ts", "utf8");
const historyRoute = fs.readFileSync("src/server/generation-history-routes.ts", "utf8");
const historyUi = fs.readFileSync("src/client/CanvasGenerationHistory.tsx", "utf8");
const inspector = fs.readFileSync("src/client/CanvasContextInspector.tsx", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");

describe("generation history", () => {
  it("lists jobs by project and source node without a new persistence table", () => {
    expect(entry).toContain("generationHistoryRoutes");
    expect(historyRoute).toContain("FROM generation_jobs j");
    expect(historyRoute).toContain("LEFT JOIN generation_results r ON r.job_id = j.id");
    expect(historyRoute).toContain("j.project_id = ?1 AND j.source_node_id = ?2");
    expect(historyRoute).toContain("ORDER BY j.created_at DESC");
    expect(historyRoute).toContain("LIMIT 12");
  });

  it("surfaces provider, cost, failure and result information in the inspector", () => {
    expect(historyRoute).toContain("estimatedCredits");
    expect(historyRoute).toContain("actualCredits");
    expect(historyRoute).toContain("providerModel");
    expect(historyUi).toContain("Abrir resultado");
    expect(historyUi).toContain("errorCode");
    expect(inspector).toContain("<CanvasGenerationHistory");
    expect(inspector).toContain("sourceNodeId={node.id}");
  });
});

describe("generation concurrency", () => {
  it("locks only the node that is currently running", () => {
    expect(canvas).toContain("runningGenerationNodeIds");
    expect(canvas).toContain("new Set()");
    expect(canvas).toContain("runningGenerationNodeIds.has(nodeId)");
    expect(canvas).toContain("markGenerationRunning(nodeId, true)");
    expect(canvas).toContain("markGenerationRunning(nodeId, false)");
    expect(canvas).not.toContain("if (runningGenerationNodeId) return");
  });

  it("uses the per-node lock in cards and inspector", () => {
    expect(canvas).toContain("const running = runningGenerationNodeIds.has(node.id)");
    expect(canvas).toContain("running={runningGenerationNodeIds.has(selectedNode.id)}");
  });
});
