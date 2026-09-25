import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const boot = readFileSync("scripts/agent/boot.mjs", "utf8");
const agent = readFileSync("scripts/agent/image-agent.mjs", "utf8");
const accessClient = readFileSync("scripts/agent/access-client.mjs", "utf8");
const browser = readFileSync("scripts/agent/chatgpt-project.mjs", "utf8");
const readiness = readFileSync("scripts/agent/generation-readiness.mjs", "utf8");
const routes = readFileSync("src/server/agent-control-routes.ts", "utf8");
const agentControl = readFileSync("src/client/AgentControl.tsx", "utf8");
const migration = readFileSync("migrations/0009_agent_boot_control.sql", "utf8");
const envExample = readFileSync(".env.example", "utf8");
const packageJson = readFileSync("package.json", "utf8");

describe("MAJU Boot official architecture", () => {
  it("uses Boot as the only local entrypoint and removes the superseded scripts", () => {
    expect(packageJson).toContain('"agent:boot": "node scripts/agent/boot.mjs"');
    expect(packageJson).not.toContain('"agent:image"');
    expect(existsSync("scripts/image-agent/browser.mjs")).toBe(false);
    expect(existsSync("scripts/image-agent/run.mjs")).toBe(false);
  });

  it("controls one image agent through persistent Studio commands", () => {
    expect(boot).toContain("spawn(process.execPath, [IMAGE_AGENT_PATH]");
    expect(boot).toContain('desiredState = "paused"');
    expect(boot).toContain('control.command === "restart"');
    expect(boot).toContain("await stopAgent()");
    expect(routes).toContain('/agent-control/command');
    expect(routes).toContain('/agent-control/next');
    expect(routes).toContain('/agent-control/ack');
    expect(migration).toContain("generation_agent_control");
    expect(migration).toContain("generation_boot_heartbeats");
  });

  it("passes Boot and Image Agent through Cloudflare Access before the Worker token check", () => {
    expect(envExample).toContain("CF_ACCESS_CLIENT_ID=");
    expect(envExample).toContain("CF_ACCESS_CLIENT_SECRET=");
    expect(accessClient).toContain('"CF-Access-Client-Id"');
    expect(accessClient).toContain('"CF-Access-Client-Secret"');
    expect(boot).toContain('import { accessHeaders } from "./access-client.mjs"');
    expect(agent).toContain('import { accessHeaders } from "./access-client.mjs"');
    expect(boot).toContain('Authorization: `Bearer ${TOKEN}`');
    expect(agent).toContain('Authorization: `Bearer ${TOKEN}`');
    expect(agent).toContain('fetch(`${BASE_URL}/api/assets/${assetId}/content`, { headers: accessHeaders() })');
  });

  it("uses a fixed ChatGPT Project name instead of a manually copied conversation URL", () => {
    expect(envExample).toContain("CHATGPT_MAJU_PROJECT_NAME=MAJU Generation");
    expect(envExample).not.toContain("CHATGPT_MAJU_GENERATION_CHAT_URL");
    expect(browser).toContain('const ROOT_URL = "https://chatgpt.com/"');
    expect(browser).toContain("resolveProjectUrl()");
    expect(browser).toContain("writeProjectCache(href)");
    expect(browser).toContain("openFreshProjectChat()");
    expect(browser).not.toContain("CHATGPT_MAJU_GENERATION_CHAT_URL");
  });

  it("discovers Projects in the current ChatGPT sidebar even when they are buttons instead of anchors", () => {
    expect(browser).toContain("function projectEntryAction(name)");
    expect(browser).toContain("a[href], button, [role=\"link\"], [role=\"button\"]");
    expect(browser).toContain("candidate.click()");
    expect(browser).toContain("function waitForProjectContext(name");
    expect(browser).toContain("projectRoute || selected");
    expect(browser).not.toContain("function projectHrefFromPage(name)");
  });

  it("does not claim jobs until the fixed ChatGPT Project is verified", () => {
    expect(browser).toContain("export function probeGenerationTarget()");
    expect(browser).toContain("projectPageLooksValid");
    expect(browser).toContain("resolveProjectUrl()");
    expect(readiness.trim()).toBe('export { probeGenerationTarget } from "./chatgpt-project.mjs";');
    expect(agent).toContain("probeGenerationTarget");
    expect(agent).toContain("if (!readiness.ok)");
    expect(agent.indexOf("if (!readiness.ok)")).toBeLessThan(agent.indexOf("const item = await nextItem()"));
    expect(agentControl).toContain('state === "error" ? "Bloqueado"');
    expect(agentControl).toContain("readinessDetail");
  });

  it("reuses one background tab in the existing Chrome session without opening or closing windows", () => {
    expect(browser).toContain("let generationTabId = null");
    expect(browser).toContain("function ensureGenerationTab(url = ROOT_URL)");
    expect(browser).toContain("make new tab at end of tabs of w");
    expect(browser).toContain("set w to window 1");
    expect(browser).not.toContain("make new window");
    expect(browser).not.toContain("close window id");
    expect(browser).not.toContain("set minimized of w to true");
  });

  it("never takes over the visible Chrome session", () => {
    expect(browser).not.toContain("chrome.activate()");
    expect(browser).not.toContain("set frontmost to true");
    expect(browser).not.toContain('keystroke "v"');
    expect(browser).not.toContain("key code 36");
    expect(browser).not.toContain("pbcopy");
    expect(browser).toContain("input.files = transfer.files");
    expect(browser).toContain("send.click()");
  });

  it("keeps DNA above text above external references", () => {
    const dna = agent.indexOf("1. MAJU DNA");
    const text = agent.indexOf("2. USER TEXT");
    const refs = agent.indexOf("3. EXTERNAL REFERENCES");
    expect(dna).toBeGreaterThan(-1);
    expect(text).toBeGreaterThan(dna);
    expect(refs).toBeGreaterThan(text);
  });

  it("uses the Identity Board plus grouped canonical authorities instead of one fixed face/body pair", () => {
    expect(agent).toContain("ids.identityBoard");
    expect(agent).toContain("ids.faceClose");
    expect(agent).toContain("ids.expressionAngle");
    expect(agent).toContain("ids.fullBody");
    expect(agent).toContain("ids.back");
    expect(agent).not.toContain("authorityAssetIds?.halfBody");
  });
});