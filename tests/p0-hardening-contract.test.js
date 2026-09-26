import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const canvas = readFileSync("src/client/CanvasPage.tsx", "utf8");
const boot = readFileSync("scripts/agent/boot.mjs", "utf8");
const cleanup = readFileSync("scripts/agent/browser-session-cleanup.mjs", "utf8");
const access = readFileSync("src/server/access-auth.ts", "utf8");

describe("Stage 6 P0 hardening", () => {
  it("uses measured node dimensions for edge geometry", () => {
    expect(canvas).toContain("new ResizeObserver(measure)");
    expect(canvas).toContain("nodeSizes[source.id]");
    expect(canvas).toContain("nodeSizes[target.id]");
    expect(canvas).not.toContain("NODE_HEIGHT");
  });

  it("keeps cancelled terminal and polling alive across transient failures", () => {
    expect(canvas).toContain('new Set<string>(["completed", "partial", "failed", "cancelled"])');
    expect(canvas).toContain("failures += 1");
    expect(canvas).toContain("15000");
  });

  it("cleans only owned generation tabs before Boot stops an Agent", () => {
    expect(boot).toContain("closeOwnedGenerationTabs();");
    expect(cleanup).toContain("window.name");
    expect(cleanup).toContain("if marker starts with");
  });

  it("protects user-facing Agent control mutations with Access", () => {
    expect(access).toContain('path === "/api/agent-control/command"');
    expect(access).toContain('path === "/api/agent-control/cancel-current"');
  });
});
