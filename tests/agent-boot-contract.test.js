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

  it("pins the official ChatGPT Project by URL instead of discovering it through the UI", () => {
    expect(envExample).toContain("CHATGPT_MAJU_PROJECT_URL=https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project");
    expect(browser).toContain('const DEFAULT_PROJECT_URL = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project"');
    expect(browser).toContain("function projectUrl()");
    expect(browser).toContain("function projectKey()");
    expect(browser).toContain("openFreshProjectChat()");
    expect(browser).not.toContain("function clickProjectPicker()");
    expect(browser).not.toContain("function clickProjectOption(name)");
    expect(browser).not.toContain("function selectProjectForFreshChat(name");
    expect(browser).not.toContain("project_picker_not_found");
  });

  it("uses the AppleScript syntax that Chrome accepts for JavaScript execution in a tab", () => {
    expect(browser).toContain("execute t javascript");
    expect(browser).not.toContain("execute javascript ${JSON.stringify(js)} in t");
    expect(browser).not.toContain("set marker to execute javascript");
  });

  it("keeps readiness passive and opens ChatGPT only after a real generation job starts", () => {
    expect(readiness).toContain('import { probeBrowser } from "./chatgpt-project.mjs"');
    expect(readiness).toContain("export function probeGenerationTarget()");
    expect(readiness).toContain("ok: true");
    expect(readiness).toContain("deferred: true");
    expect(readiness).not.toContain("ensureGenerationTab");
    expect(readiness).not.toContain("navigate(");
    expect(readiness).not.toContain("waitForComposer");
    expect(agent).toContain("const item = await nextItem()");
    expect(browser).toContain("export async function generateInChatGPT");
    const generateStart = browser.indexOf("export async function generateInChatGPT");
    const openFresh = browser.indexOf("openFreshProjectChat();", generateStart);
    expect(openFresh).toBeGreaterThan(generateStart);
  });

  it("expires pending jobs from an older Agent session before they can open ChatGPT", () => {
    expect(agent).toContain("const SESSION_STARTED_AT = new Date().toISOString()");
    expect(agent).toContain("createdAt < sessionStartedAt");
    expect(agent).toContain('"agent_session_expired"');
    expect(agent).toContain("continue;");
    const expiry = agent.indexOf('"agent_session_expired"');
    const generation = agent.indexOf("await processItem(item)");
    expect(expiry).toBeGreaterThan(-1);
    expect(generation).toBeGreaterThan(expiry);
  });

  it("recovers and reuses one marked background tab across Agent restarts", () => {
    expect(browser).toContain('const AGENT_TAB_MARKER = "__MAJUSTUDIO_GENERATION_TAB_V1__"');
    expect(browser).toContain("function recoverGenerationTab()");
    expect(browser).toContain("sessionStorage.getItem");
    expect(browser).toContain("sessionStorage.setItem");
    expect(browser).toContain("make new tab at end of tabs of w");
    expect(browser).toContain("set previousIndex to active tab index of w");
    expect(browser).toContain("set active tab index of w to previousIndex");
    expect(browser).not.toContain("make new window");
    expect(browser).not.toContain("close window id");
  });

  it("injects attachments without localhost transport and verifies the composer before sending", () => {
    expect(browser).not.toContain('http://127.0.0.1');
    expect(browser).not.toContain("ensureShareServer");
    expect(browser).toContain('readFileSync(filePath).toString("base64")');
    expect(browser).toContain("const BASE64_CHUNK_SIZE = 24_000");
    expect(browser).toContain("input.files = transfer.files");
    expect(browser).toContain("function attachmentReady(fileName, before)");
    expect(browser).toContain("function composerText()");
    expect(browser).toContain('throw new Error("prompt não apareceu no composer do ChatGPT")');
    expect(browser).toContain("confirmSubmittedTurn(text)");
  });

  it("never takes over the visible Chrome session", () => {
    expect(browser).not.toContain("set frontmost to true");
    expect(browser).not.toContain("activate application");
    expect(browser).not.toContain('keystroke "v"');
    expect(browser).not.toContain("key code 36");
    expect(browser).not.toContain("pbcopy");
    expect(browser).toContain("input.files = transfer.files");
    expect(browser).toContain("send.click()");
  });

  it("keeps the generated image return path back to the Studio pipeline", () => {
    expect(browser).toContain("startDownload(state.newImage.src, filename)");
    expect(browser).toContain("copyFileSync(downloadPath, dest)");
    expect(browser).toContain("return dest");
    expect(agent).toContain("const resultPath = await generateInChatGPT");
    expect(agent).toContain("await complete(item.id, resultPath)");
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
