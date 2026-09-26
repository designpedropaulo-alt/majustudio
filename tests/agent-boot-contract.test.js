import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const boot = readFileSync("scripts/agent/boot.mjs", "utf8");
const agent = readFileSync("scripts/agent/image-agent.mjs", "utf8");
const accessClient = readFileSync("scripts/agent/access-client.mjs", "utf8");
const browser = readFileSync("scripts/agent/chatgpt-project.mjs", "utf8");
const readiness = readFileSync("scripts/agent/generation-readiness.mjs", "utf8");
const routes = readFileSync("src/server/agent-control-routes.ts", "utf8");
const migration = readFileSync("migrations/0009_agent_boot_control.sql", "utf8");
const envExample = readFileSync(".env.example", "utf8");
const packageJson = readFileSync("package.json", "utf8");

describe("MAJU Boot official architecture", () => {
  it("uses Boot as the only local entrypoint", () => {
    expect(packageJson).toContain('"agent:boot": "node scripts/agent/boot.mjs"');
    expect(packageJson).not.toContain('"agent:image"');
    expect(existsSync("scripts/image-agent/browser.mjs")).toBe(false);
    expect(existsSync("scripts/image-agent/run.mjs")).toBe(false);
  });

  it("controls one image agent through persistent Studio commands", () => {
    expect(boot).toContain("spawn(process.execPath, [IMAGE_AGENT_PATH]");
    expect(boot).toContain('control.command === "restart"');
    expect(routes).toContain('/agent-control/command');
    expect(routes).toContain('/agent-control/next');
    expect(routes).toContain('/agent-control/ack');
    expect(migration).toContain("generation_agent_control");
  });

  it("passes Boot and Image Agent through Cloudflare Access", () => {
    expect(envExample).toContain("CF_ACCESS_CLIENT_ID=");
    expect(envExample).toContain("CF_ACCESS_CLIENT_SECRET=");
    expect(accessClient).toContain('"CF-Access-Client-Id"');
    expect(accessClient).toContain('"CF-Access-Client-Secret"');
    expect(boot).toContain('import { accessHeaders } from "./access-client.mjs"');
    expect(agent).toContain('import { accessHeaders } from "./access-client.mjs"');
  });

  it("pins the real MAJUSTUDIO generation root proven by the authenticated Chrome session", () => {
    expect(envExample).toContain("CHATGPT_MAJU_GENERATION_ROOT_URL=https://chatgpt.com/g/g-p-6ab5df7f3fc88191a9d6822a52640ad0-majustudio");
    expect(browser).toContain('const DEFAULT_GENERATION_ROOT_URL = "https://chatgpt.com/g/g-p-6ab5df7f3fc88191a9d6822a52640ad0-majustudio"');
    expect(browser).toContain("function generationRootUrl()");
    expect(browser).toContain("function generationChatKey()");
    expect(browser).not.toContain("CHATGPT_MAJU_PROJECT_URL");
    expect(browser).not.toContain("g-p-6ab6e8b686788191b485039067a403aa");
  });

  it("uses the Chrome AppleScript syntax proven on the real Mac", () => {
    expect(browser).toContain("execute t javascript");
    expect(browser).toContain("execute active tab of front window javascript");
    expect(browser).not.toContain("execute javascript ${JSON.stringify(js)} in t");
  });

  it("keeps readiness passive and opens ChatGPT only after a real generation job starts", () => {
    expect(readiness).toContain('import { probeBrowser } from "./chatgpt-project.mjs"');
    expect(readiness).toContain("deferred: true");
    expect(agent).toContain("const item = await nextItem()");
    const generateStart = browser.indexOf("export async function generateInChatGPT");
    const openFresh = browser.indexOf("openFreshGenerationChat();", generateStart);
    expect(generateStart).toBeGreaterThan(-1);
    expect(openFresh).toBeGreaterThan(generateStart);
  });

  it("expires pending jobs from an older Agent session before they can open ChatGPT", () => {
    expect(agent).toContain("const SESSION_STARTED_AT = new Date().toISOString()");
    expect(agent).toContain("createdAt < sessionStartedAt");
    expect(agent).toContain('"agent_session_expired"');
  });

  it("uses the proven old-Studio clipboard transport for files and prompt", () => {
    expect(browser).toContain("function attachFileViaClipboard(filePath)");
    expect(browser).toContain("set the clipboard to theFile");
    expect(browser).toContain('keystroke "v" using {command down}');
    expect(browser).toContain('spawnSync("pbcopy"');
    expect(browser).toContain("key code 36");
    expect(browser).toContain("composerAttachmentCount()");
    expect(browser).toContain("waitForSubmittedUserTurn(text, baseline.turnCount || 0)");
    expect(browser).not.toContain("DataTransfer");
    expect(browser).not.toContain("input.files =");
    expect(browser).not.toContain("BASE64_CHUNK_SIZE");
    expect(browser).not.toContain('http://127.0.0.1');
  });

  it("tracks the isolated generation tab by Chrome IDs and returns focus immediately after submit", () => {
    expect(browser).toContain("activeGenerationWindowId");
    expect(browser).toContain("activeGenerationTabId");
    expect(browser).toContain("rememberGenerationTabIdentity()");
    expect(browser).toContain("closeStaleGenerationTabs()");
    expect(browser).toContain("closeGenerationTab()");
    const enter = browser.indexOf("pressEnter();");
    const returnStudio = browser.indexOf("focusPreviousTab();", enter);
    const confirm = browser.indexOf("waitForSubmittedUserTurn", returnStudio);
    expect(enter).toBeGreaterThan(-1);
    expect(returnStudio).toBeGreaterThan(enter);
    expect(confirm).toBeGreaterThan(returnStudio);
  });

  it("keeps the generated image return path back to the Studio pipeline", () => {
    expect(browser).toContain("startAuthenticatedImageDownload(state.newImage.src, filename)");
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

  it("sends only the canonical Identity Board from DNA", () => {
    expect(agent).toContain("dna?.authorityAssetIds?.identityBoard");
    expect(agent).toContain("sole canonical visual identity authority");
    expect(agent).not.toContain("ids.faceClose");
    expect(agent).not.toContain("ids.expressionAngle");
    expect(agent).not.toContain("ids.fullBody");
    expect(agent).not.toContain("ids.back");
  });
});
