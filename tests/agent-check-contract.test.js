import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));

describe("Agent syntax audit coverage", () => {
  it("checks every active Agent module used by the runtime", () => {
    const command = String(pkg.scripts?.["agent:check"] || "");
    expect(command).toContain("scripts/agent/access-client.mjs");
    expect(command).toContain("scripts/agent/boot.mjs");
    expect(command).toContain("scripts/agent/browser-session-cleanup.mjs");
    expect(command).toContain("scripts/agent/image-agent.mjs");
    expect(command).toContain("scripts/agent/chatgpt-project.mjs");
    expect(command).toContain("scripts/agent/generation-readiness.mjs");
    expect(command).toContain("scripts/agent/macos-service.mjs");
  });
});
