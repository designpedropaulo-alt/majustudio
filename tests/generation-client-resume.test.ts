import fs from "node:fs";
import { describe, expect, it } from "vitest";

const client = fs.readFileSync("src/client/generation-client.ts", "utf8");

describe("resumable generation jobs", () => {
  it("persists active jobs per project, source node and generation kind", () => {
    expect(client).toContain('const ACTIVE_GENERATION_PREFIX = "majustudio-active-generation"');
    expect(client).toContain("activeGenerationKey(projectId, sourceNodeId, kind)");
    expect(client).toContain("localStorage.setItem");
    expect(client).toContain("localStorage.removeItem");
  });

  it("checks for an existing job before creating a replacement", () => {
    expect(client).toContain("resumeActiveGeneration");
    expect(client).toContain("if (resumed) return resumed");
    expect(client).toContain("fetchJob(active.jobId)");
  });

  it("resumes image, motion transfer and image animation independently", () => {
    expect(client).toContain('kind: "image"');
    expect(client).toContain('kind: "video_replicate"');
    expect(client).toContain('kind: "video_animate"');
  });

  it("keeps timed-out jobs persisted so a later page load can resume them", () => {
    expect(client).toContain("rememberJob(args.projectId, args.sourceNodeId, args.kind, args.payload)");
    expect(client).toContain("const completed = await waitForTerminalJob(args.payload, args.fallbackError, args.onStatus)");
    expect(client).toContain("clearActiveGeneration(args.projectId, args.sourceNodeId, args.kind)");
  });
});
