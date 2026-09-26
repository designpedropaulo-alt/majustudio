import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const boot = readFileSync("scripts/agent/boot.mjs", "utf8");

describe("MAJUSTUDIO single Image Agent process", () => {
  it("reclaims an orphan Image Agent before starting a new one", () => {
    expect(boot).toContain('const IMAGE_AGENT_LOCK_PATH = path.join(os.tmpdir(), "majustudio-image-agent.lock")');
    expect(boot).toContain("async function reclaimOrphanAgent()");
    expect(boot).toContain('process.kill(pid, "SIGTERM")');
    expect(boot).toContain('process.kill(pid, "SIGKILL")');
    expect(boot).toContain("await reclaimOrphanAgent()");
  });

  it("does not spawn while another locked agent is alive", () => {
    expect(boot).toContain("const lockedPid = readLockedAgentPid()");
    expect(boot).toContain("if (lockedPid && processAlive(lockedPid))");
    expect(boot).toContain("nextRestartAt = Date.now() + RESTART_BACKOFF_MS");
  });
});
