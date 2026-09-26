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

  it("pins the correct MAJUSTUDIO project URL", () => {
    const projectUrl = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";
    expect(envExample).toContain(`CHATGPT_MAJU_GENERATION_ROOT_URL=${projectUrl}`);
    expect(browser).toContain(`const DEFAULT_GENERATION_ROOT_URL = "${projectUrl}"`);
    expect(browser).toContain("function generationRootUrl()");
    expect(browser).toContain("function generationChatKey()");
    expect(browser).toContain('.replace(/\\/project$/, "")');
    expect(browser).not.toContain("g-p-6ab5df7f3fc88191a9d6822a52640ad0-majustudio");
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
    const generateStart = browser.indexOf("async function generateImagesInChatGPT");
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
    expect(browser).not.toContain("DataTransfer");
    expect(browser).not.toContain("input.files =");
    expect(browser).not.toContain("BASE64_CHUNK_SIZE");
    expect(browser).not.toContain('http://127.0.0.1');
  });

  it("does not fail a real generation only because the user-turn selector changed", () => {
    expect(browser).toContain("waitForSubmittedUserTurn(text, baseline.turnCount || 0)");
    expect(browser).toContain("location.pathname.includes('/c/')");
    expect(browser).toContain('return "__submitted_unconfirmed__"');
    expect(browser).not.toContain('throw new Error("não consegui confirmar o turno atual enviado ao ChatGPT")');
    const enter = browser.indexOf("pressEnter();");
    const submitted = browser.indexOf("submitted = true;", enter);
    const returnStudio = browser.indexOf("focusPreviousTab();", submitted);
    expect(enter).toBeGreaterThan(-1);
    expect(submitted).toBeGreaterThan(enter);
    expect(returnStudio).toBeGreaterThan(submitted);
  });

  it("detects generated images rendered by Work outside legacy conversation turns", () => {
    expect(browser).toContain("renderedLarge");
    expect(browser).toContain("naturalLarge");
    expect(browser).toContain("main img, [role=\"main\"] img, article img, img");
    expect(browser).toContain("composerArea?.contains(img)");
    expect(browser).toContain("img.closest('[data-message-author-role=\"user\"]')");
  });

  it("uses one isolated marked generation tab per real job and removes stale agent tabs", () => {
    expect(browser).toContain('const GENERATION_MARKER_PREFIX = "majustudio-agent-generation-"');
    expect(browser).toContain("window.name");
    expect(browser).toContain("closeStaleGenerationTabs()");
    expect(browser).toContain("closeGenerationTab()");
    expect(browser).toContain("focusPreviousTab()");
    expect(browser).not.toContain("activeGenerationWindowId");
    expect(browser).not.toContain("activeGenerationTabId");
    expect(browser).not.toContain("rememberGenerationTabIdentity()");
  });

  it("never marks or closes an unverified non-generation tab", () => {
    expect(browser).toContain("function waitReadyActiveGeneration");
    expect(browser).toContain("if (href.includes(key) && ready === \"complete\") return href;");
    expect(browser).toContain("if (!href.includes(generationChatKey())) throw new Error(`Project MAJUSTUDIO incorreto: ${href}`)");
    const staleStart = browser.indexOf("function closeStaleGenerationTabs()");
    const closeStart = browser.indexOf("function closeGenerationTab()");
    const waitStart = browser.indexOf("function waitReadyActiveGeneration");
    expect(staleStart).toBeGreaterThan(-1);
    expect(closeStart).toBeGreaterThan(staleStart);
    expect(waitStart).toBeGreaterThan(closeStart);
    expect(browser.slice(staleStart, closeStart)).toContain("if u contains");
    expect(browser.slice(closeStart, waitStart)).toContain("if u contains");
  });

  it("keeps the generated image return path back to the Studio pipeline", () => {
    expect(browser).toContain("startAuthenticatedImageDownload(image.src, filename)");
    expect(browser).toContain("copyFileSync(download.path, dest)");
    expect(browser).toContain("return ordered");
    expect(agent).toContain("const resultPath = await generateInChatGPT");
    expect(agent).toContain("await complete(item.id, resultPath)");
    expect(agent).toContain("const resultPaths = await generateBatchInChatGPT");
    expect(agent).toContain("await complete(batchItems[index].id, resultPaths[index])");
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
