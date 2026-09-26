import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const agent = readFileSync("scripts/agent/image-agent.mjs", "utf8");
const browser = readFileSync("scripts/agent/chatgpt-project.mjs", "utf8");
const control = readFileSync("src/client/AgentControl.tsx", "utf8");
const controlCss = readFileSync("src/client/agent-control.css", "utf8");

describe("Stage 6 grouped image batch flow", () => {
  it("executes an image_batch as one ChatGPT request instead of one request per item", () => {
    expect(agent).toContain('item?.request?.kind === "image_batch"');
    expect(agent).toContain("await processImageBatch(item)");
    expect(agent).toContain("const resultPaths = await generateBatchInChatGPT");
    expect(agent).toContain("expectedCount: batchItems.length");
    expect(agent).toContain("for (let index = 0; index < batchItems.length; index += 1)");
    expect(agent).toContain("await complete(batchItems[index].id, resultPaths[index])");
    expect(agent).toContain("Return exactly ${items.length} generated images and no prose.");
  });

  it("attaches DNA once and every batch reference in the same batch preparation", () => {
    expect(agent).toContain("async function prepareBatch(run)");
    expect(agent).toContain("for (const [assetId, label] of dnaAttachments(items[0].request?.dna))");
    expect(agent).toContain("BATCH REFERENCE ${index + 1}");
    expect(agent).toContain("Do not combine references into a collage, grid, contact sheet or one shared scene.");
  });

  it("keeps one invisible browser session open until every expected generated image is collected", () => {
    expect(browser).toContain("async function generateImagesInChatGPT");
    expect(browser).toContain("const browser = await startBackgroundChrome()");
    expect(browser).toContain("page = await createProjectPage()");
    expect(browser).toContain("const downloadedKeys = new Set()");
    expect(browser).toContain("if (paths.length >= expectedCount)");
    expect(browser).toContain("export async function generateBatchInChatGPT");
    expect(browser).toContain("await closeProjectPage(page)");
    expect(browser).toContain("await stopBackgroundChrome(browser)");
  });

  it("fails fast when the provider finishes with a blocked or failed generation", () => {
    expect(browser).toContain("isProviderFailurePage");
    expect(browser).toContain("provider_generation_failed");
    expect(browser).toContain("provider_refusal");
    expect(agent).toContain('code: "chatgpt_generation_failed"');
    expect(agent).toContain('code: "chatgpt_refusal"');
  });

  it("keeps Agent working for the complete batch instead of idling between items", () => {
    const start = agent.indexOf("async function processImageBatch");
    const end = agent.indexOf("async function main", start);
    const batch = agent.slice(start, end);
    expect(batch).toContain('heartbeat("working"');
    expect(batch).toContain('heartbeat("idle", null)');
    expect(batch.indexOf('heartbeat("idle", null)')).toBeGreaterThan(batch.indexOf("for (let index = 0; index < batchItems.length; index += 1)"));
  });

  it("shows Cancelar geração without requiring the Agent panel to be opened", () => {
    expect(control).toContain('className="agentControlBar"');
    expect(control).toContain('className="agentCancelPill"');
    expect(control).toContain('"Cancelar geração"');
    expect(control).toContain('fetch("/api/agent-control/cancel-current"');
    expect(controlCss).toContain(".agentCancelPill");
  });
});
