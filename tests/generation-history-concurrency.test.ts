import fs from "node:fs";
import { describe, expect, it } from "vitest";

const entry = fs.readFileSync("src/server/entry.ts", "utf8");
const historyRoute = fs.readFileSync("src/server/generation-history-routes.ts", "utf8");

describe("generation history backend", () => {
  it("lists jobs by project and source node without a new persistence table", () => {
    expect(entry).toContain("generationHistoryRoutes");
    expect(historyRoute).toContain("FROM generation_jobs j");
    expect(historyRoute).toContain("LEFT JOIN generation_results r ON r.job_id = j.id");
    expect(historyRoute).toContain("j.project_id = ?1 AND j.source_node_id = ?2");
    expect(historyRoute).toContain("ORDER BY j.created_at DESC");
    expect(historyRoute).toContain("LIMIT 12");
  });
  it("returns provider, cost, failure and result information", () => {
    expect(historyRoute).toContain("estimatedCredits");
    expect(historyRoute).toContain("actualCredits");
    expect(historyRoute).toContain("providerModel");
    expect(historyRoute).toContain("errorCode");
  });
});
