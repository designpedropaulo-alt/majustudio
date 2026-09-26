import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const controls = readFileSync("src/server/agent-control-routes.ts", "utf8");
const ui = readFileSync("src/client/AgentControl.tsx", "utf8");
const canvas = readFileSync("src/shared/canvas.ts", "utf8");
const migration = readFileSync("migrations/0014_generation_cancelled_status.sql", "utf8");
const boot = readFileSync("scripts/agent/boot.mjs", "utf8");
const browserCleanup = readFileSync("scripts/agent/browser-session-cleanup.mjs", "utf8");

describe("Agent cancellation controls", () => {
  it("supports a real cancelled generation state in shared types and D1", () => {
    expect(canvas).toContain('"cancelled"');
    expect(migration).toContain("'cancelled'");
    expect(migration).toContain("generation_items_cancelled_terminal");
    expect(migration).toContain("generation_runs_cancelled_terminal");
  });

  it("preserves the intermediate result asset column while rebuilding generation_items", () => {
    expect(migration).toContain("result_input_asset_id TEXT REFERENCES canvas_input_assets(id) ON DELETE SET NULL");
    expect(migration).toContain("created_at,updated_at,completed_at,result_input_asset_id");
    expect(migration).toContain("idx_generation_items_result_input_asset");
  });

  it("cancels active ChatGPT generation immediately instead of waiting for stale expiry", () => {
    expect(controls).toContain("cancelActiveChatgptGenerations");
    expect(controls).toContain("status='cancelled'");
    expect(controls).toContain("error_code='user_cancelled'");
    expect(controls).toContain('/agent-control/cancel-current');
    expect(controls).toContain("command='restart'");
  });

  it("stopping the Agent also cancels its active job before pausing", () => {
    expect(controls).toContain('if (action === "pause") await cancelActiveChatgptGenerations(c.env.DB);');
    expect(controls).toContain('action === "pause" ? "paused" : "active"');
  });

  it("closes only MAJUSTUDIO-owned generation tabs before stop, restart or orphan recovery", () => {
    expect(boot).toContain('import { closeOwnedGenerationTabs } from "./browser-session-cleanup.mjs"');
    expect(boot).toContain("closeOwnedGenerationTabs();");
    expect(browserCleanup).toContain("majustudio-agent-generation-");
    expect(browserCleanup).toContain("g-p-6ab6e8b686788191b485039067a403aa");
    expect(browserCleanup).toContain("if marker starts with");
  });

  it("keeps cancel generation and stop Agent as separate user actions", () => {
    expect(ui).toContain("Cancelar geração");
    expect(ui).toContain("Parar Agent");
    expect(ui).toContain('/api/agent-control/cancel-current');
    expect(ui).not.toContain("A geração atual termina antes que o Agent possa ser pausado");
  });
});
