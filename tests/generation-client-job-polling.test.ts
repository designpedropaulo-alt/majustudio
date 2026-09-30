import fs from "node:fs";
import { describe, expect, it } from "vitest";

const client = fs.readFileSync("src/client/generation-client.ts", "utf8");

describe("generation client job polling", () => {
  it("waits for queued or running jobs instead of requiring immediate success", () => {
    expect(client).toContain('job.status !== "queued" && job.status !== "running"');
    expect(client).toContain('fetch(`/api/generation-jobs/${encodeURIComponent(job.id)}`');
    expect(client).toContain('cache: "no-store"');
  });

  it("keeps polling bounded and surfaces terminal failures", () => {
    expect(client).toContain("JOB_POLL_TIMEOUT_MS");
    expect(client).toContain('job.status === "failed"');
    expect(client).toContain('_timeout`');
    expect(client).toContain('_result_missing`');
  });

  it("uses the same terminal-job contract for image, motion and animation", () => {
    expect(client.match(/waitForTerminalJob\(jobPayload/g)?.length).toBe(3);
    expect(client).toContain('waitForTerminalJob(jobPayload, "generation_failed")');
    expect(client).toContain('waitForTerminalJob(jobPayload, "motion_transfer_failed")');
    expect(client).toContain('waitForTerminalJob(jobPayload, "image_animation_failed")');
  });
});
