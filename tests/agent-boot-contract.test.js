import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const boot = readFileSync("scripts/agent/boot.mjs", "utf8");
const agent = readFileSync("scripts/agent/image-agent.mjs", "utf8");
const accessClient = readFileSync("scripts/agent/access-client.mjs", "utf8");
const browser = readFileSync("scripts/agent/chatgpt-project.mjs", "utf8");
const login = readFileSync("scripts/agent/chatgpt-login.mjs", "utf8");
const cleanup = readFileSync("scripts/agent/browser-session-cleanup.mjs", "utf8");
const readiness = readFileSync("scripts/agent/generation-readiness.mjs", "utf8");
const routes = readFileSync("src/server/agent-control-routes.ts", "utf8");
const migration = readFileSync("migrations/0009_agent_boot_control.sql", "utf8");
const envExample = readFileSync(".env.example", "utf8");
const packageJson = readFileSync("package.json", "utf8");

describe("MAJU Boot official architecture", () => {
  it("uses Boot as the only persistent local entrypoint", () => {
    expect(packageJson).toContain('"agent:boot": "node scripts/agent/boot.mjs"');
    expect(packageJson).toContain('"agent:login": "node scripts/agent/chatgpt-login.mjs"');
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

  it("pins the correct MAJUSTUDIO project URL", () => {
    const projectUrl = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";
    expect(envExample).toContain(`CHATGPT_MAJU_GENERATION_ROOT_URL=${projectUrl}`);
    expect(browser).toContain(`const DEFAULT_GENERATION_ROOT_URL = "${projectUrl}"`);
    expect(login).toContain(`const PROJECT_URL = "${projectUrl}"`);
    expect(browser).toContain("function generationRootUrl()");
    expect(browser).not.toContain("g-p-6ab5df7f3fc88191a9d6822a52640ad0-majustudio");
  });

  it("runs ChatGPT in a dedicated headless Chrome profile without foreground keystrokes", () => {
    expect(browser).toContain('"--headless=new"');
    expect(browser).toContain('`--remote-debugging-port=${debugPort()}`');
    expect(browser).toContain('"--remote-allow-origins=*"');
    expect(browser).toContain('`--user-data-dir=${PROFILE_DIR}`');
    expect(browser).toContain('"ChromeAgent"');
    expect(browser).toContain('new WebSocket(this.url)');
    expect(browser).toContain('DOM.setFileInputFiles');
    expect(browser).toContain('Input.insertText');
    expect(browser).toContain('Input.dispatchKeyEvent');
    expect(browser).not.toContain('keystroke "v"');
    expect(browser).not.toContain('spawnSync("pbcopy"');
    expect(browser).not.toContain("set frontmost to true");
    expect(browser).not.toContain("activate\n");
  });

  it("keeps the normal Chrome profile isolated from the automation profile", () => {
    expect(browser).toContain('"Library", "Application Support", "MAJUSTUDIO", "ChromeAgent"');
    expect(login).toContain('"Library", "Application Support", "MAJUSTUDIO", "ChromeAgent"');
    expect(login).toContain('`--user-data-dir=${PROFILE_DIR}`');
    expect(cleanup).toContain('const BACKGROUND_PROFILE_MARKER = "MAJUSTUDIO/ChromeAgent"');
    expect(cleanup).toContain('spawnSync("pkill", ["-f", BACKGROUND_PROFILE_MARKER]');
  });

  it("cleans a residual login Chrome before starting a new Boot session", () => {
    const mainStart = boot.indexOf("async function main()");
    const cleanupStart = boot.indexOf("closeOwnedGenerationTabs();", mainStart);
    const reclaimStart = boot.indexOf("await reclaimOrphanAgent();", mainStart);
    expect(mainStart).toBeGreaterThan(-1);
    expect(cleanupStart).toBeGreaterThan(mainStart);
    expect(reclaimStart).toBeGreaterThan(cleanupStart);
    expect(boot.slice(cleanupStart, reclaimStart)).toContain("await sleep(400)");
  });

  it("keeps readiness passive and starts the background browser only after a job", () => {
    expect(readiness).toContain('import { probeBrowser } from "./chatgpt-project.mjs"');
    expect(readiness).toContain("deferred: true");
    expect(readiness).toContain("ChatGPT roda invisível em segundo plano");
    expect(agent).toContain("const item = await nextItem()");
    const generateStart = browser.indexOf("async function generateImagesInChatGPT");
    const browserStart = browser.indexOf("await startBackgroundChrome()", generateStart);
    expect(generateStart).toBeGreaterThan(-1);
    expect(browserStart).toBeGreaterThan(generateStart);
  });

  it("provides a one-time explicit login bootstrap instead of falling back to foreground automation", () => {
    expect(login).toContain("Login do navegador invisível");
    expect(browser).toContain("background_auth_required");
    expect(browser).toContain("npm run agent:login");
    expect(browser).not.toContain("focusPreviousTab");
    expect(browser).not.toContain("focusGenerationTab");
  });

  it("expires pending jobs from an older Agent session before they can open ChatGPT", () => {
    expect(agent).toContain("const SESSION_STARTED_AT = new Date().toISOString()");
    expect(agent).toContain("createdAt < sessionStartedAt");
    expect(agent).toContain('"agent_session_expired"');
  });

  it("keeps image return directly in the Agent without visible browser downloads", () => {
    expect(browser).toContain("async function fetchImage(cdp, src)");
    expect(browser).toContain("Buffer.from(payload.data || \"\", \"base64\")");
    expect(browser).toContain("writeFileSync(file, bytes)");
    expect(browser).not.toContain("DOWNLOADS_DIR");
    expect(browser).not.toContain("a.download");
    expect(agent).toContain("const resultPath = await generateInChatGPT");
    expect(agent).toContain("await complete(item.id, resultPath)");
    expect(agent).toContain("const resultPaths = await generateBatchInChatGPT");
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