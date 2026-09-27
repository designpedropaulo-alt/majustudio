import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const activeFilesThatMustStayProviderNeutral = [
  ".env.example",
  ".github/workflows/ci.yml",
  "package.json",
  "src/server/entry.ts",
  "src/server/generation-preflight-routes.ts",
  "src/shared/generation.ts",
  "src/client/main.tsx",
  "src/client/CanvasPage.tsx",
].map((path) => ({ path, content: readFileSync(path, "utf8") }));

const retiredRuntimeFiles = [
  "src/server/poyo.ts",
  "src/server/poyo-image-routes.ts",
  "src/server/generation-routes.ts",
  "src/server/provider-media-diagnostic-routes.ts",
  "src/provider-media/entry.ts",
  "src/server/agent-control-routes.ts",
  "src/client/AgentControl.tsx",
  "src/client/agent-control.css",
  "src/shared/video.ts",
  "wrangler.provider-media.toml",
  "scripts/agent/access-client.mjs",
  "scripts/agent/boot.mjs",
  "scripts/agent/browser-session-cleanup.mjs",
  "scripts/agent/chatgpt-login.mjs",
  "scripts/agent/chatgpt-project.mjs",
  "scripts/agent/generation-readiness.mjs",
  "scripts/agent/image-agent.mjs",
  "scripts/agent/macos-service.mjs",
];

describe("Stage 6 clean baseline", () => {
  it("has no retired Agent or provider runtime files", () => {
    for (const path of retiredRuntimeFiles) expect(existsSync(path), path).toBe(false);
  });

  it("keeps the active runtime provider-neutral", () => {
    for (const { path, content } of activeFilesThatMustStayProviderNeutral) {
      expect(content, path).not.toMatch(/poyo/i);
      expect(content, path).not.toContain("MAJUSTUDIO_AGENT_TOKEN");
      expect(content, path).not.toContain("CHATGPT_MAJU_");
      expect(content, path).not.toContain("Geração no ChatGPT");
      expect(content, path).not.toContain("/api/generation-runs");
      expect(content, path).not.toContain("/api/video-quote");
    }
  });

  it("introduces only a provider-neutral preflight before any paid generation adapter", () => {
    const entry = readFileSync("src/server/entry.ts", "utf8");
    const preflight = readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    const shared = readFileSync("src/shared/generation.ts", "utf8");
    expect(entry).toContain("generationPreflightRoutes");
    expect(preflight).toContain('generationPreflightRoutes.post("/generation-preflights"');
    expect(preflight).toContain("provider: null");
    expect(shared).toContain("provider: null");
    expect(preflight).not.toContain("submit");
    expect(preflight).not.toContain("credits");
  });
});
