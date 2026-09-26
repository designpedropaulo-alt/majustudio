import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const MIN_IMAGE_BYTES = 40 * 1024;
const DEFAULT_GENERATION_ROOT_URL = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";
const DEFAULT_CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DEFAULT_DEBUG_PORT = 9237;
const PROFILE_DIR = path.join(os.homedir(), "Library", "Application Support", "MAJUSTUDIO", "ChromeAgent");

function projectName() {
  return String(process.env.CHATGPT_MAJU_PROJECT_NAME || "MAJUSTUDIO").trim() || "MAJUSTUDIO";
}

function generationRootUrl() {
  const raw = String(process.env.CHATGPT_MAJU_GENERATION_ROOT_URL || DEFAULT_GENERATION_ROOT_URL).trim() || DEFAULT_GENERATION_ROOT_URL;
  let parsed;
  try { parsed = new URL(raw); } catch { throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL inválida"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== "chatgpt.com") throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL deve apontar para https://chatgpt.com");
  parsed.search = "";
  parsed.hash = "";
  if (!/^\/g\/g-p-[a-z0-9]+\/project\/?$/i.test(parsed.pathname)) throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL deve apontar para o link direto /project do MAJUSTUDIO");
  parsed.pathname = parsed.pathname.replace(/\/$/, "");
  return parsed.toString().replace(/\/$/, "");
}

function chromeBinary() {
  return String(process.env.MAJUSTUDIO_CHROME_BIN || DEFAULT_CHROME_BIN).trim() || DEFAULT_CHROME_BIN;
}

function debugPort() {
  const parsed = Number(process.env.MAJUSTUDIO_CHROME_DEBUG_PORT || DEFAULT_DEBUG_PORT);
  return Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65535 ? parsed : DEFAULT_DEBUG_PORT;
}

function profileReady() {
  return existsSync(path.join(PROFILE_DIR, "Default")) || existsSync(path.join(PROFILE_DIR, "Local State"));
}

async function jsonEndpoint(pathname, init) {
  const response = await fetch(`http://127.0.0.1:${debugPort()}${pathname}`, init);
  if (!response.ok) throw new Error(`background_browser_http_${response.status}`);
  return response.json();
}

async function waitForDebugEndpoint(timeoutMs = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { return await jsonEndpoint("/json/version"); } catch {}
    await sleep(250);
  }
  throw new Error("background_browser_start_failed: Chrome headless não abriu a porta de automação");
}

async function startBackgroundChrome() {
  const bin = chromeBinary();
  if (!existsSync(bin)) throw new Error(`background_browser_missing: Google Chrome não encontrado em ${bin}`);
  try {
    await jsonEndpoint("/json/version");
    return { process: null, owned: false };
  } catch {}

  mkdirSync(PROFILE_DIR, { recursive: true });
  const child = spawn(bin, [
    "--headless=new",
    `--remote-debugging-port=${debugPort()}`,
    "--remote-allow-origins=*",
    `--user-data-dir=${PROFILE_DIR}`,
    "--profile-directory=Default",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-session-crashed-bubble",
    "--window-size=1280,1000",
    "about:blank",
  ], { stdio: "ignore" });
  child.unref?.();
  try {
    await waitForDebugEndpoint();
    return { process: child, owned: true };
  } catch (error) {
    try { child.kill("SIGTERM"); } catch {}
    throw error;
  }
}

async function stopBackgroundChrome(browser) {
  if (!browser?.owned || !browser.process) return;
  try { browser.process.kill("SIGTERM"); } catch {}
  await sleep(250);
  try { if (!browser.process.killed) browser.process.kill("SIGKILL"); } catch {}
}

class CdpClient {
  constructor(url) {
    this.url = url;
    this.socket = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      const socket = new WebSocket(this.url);
      this.socket = socket;
      const timer = setTimeout(() => reject(new Error("background_browser_ws_timeout")), 10_000);
      socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("background_browser_ws_failed")); }, { once: true });
      socket.addEventListener("message", (event) => {
        let message;
        try { message = JSON.parse(String(event.data)); } catch { return; }
        if (!message.id) return;
        const waiter = this.pending.get(message.id);
        if (!waiter) return;
        this.pending.delete(message.id);
        if (message.error) waiter.reject(new Error(`CDP ${message.error.code}: ${message.error.message}`));
        else waiter.resolve(message.result || {});
      });
      socket.addEventListener("close", () => {
        for (const waiter of this.pending.values()) waiter.reject(new Error("background_browser_ws_closed"));
        this.pending.clear();
      });
    });
  }

  send(method, params = {}) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error("background_browser_ws_not_open"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.socket?.close(); } catch {}
  }
}

async function createProjectPage() {
  const target = await jsonEndpoint(`/json/new?${encodeURIComponent(generationRootUrl())}`, { method: "PUT" });
  if (!target?.webSocketDebuggerUrl || !target?.id) throw new Error("background_browser_target_failed");
  const cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  return { cdp, targetId: target.id };
}

async function closeProjectPage(page) {
  if (!page) return;
  try { await page.cdp.send("Page.close"); } catch {}
  page.cdp.close();
  try { await fetch(`http://127.0.0.1:${debugPort()}/json/close/${encodeURIComponent(page.targetId)}`); } catch {}
}

async function evaluate(cdp, expression, { awaitPromise = false, returnByValue = true } = {}) {
  const result = await cdp.send("Runtime.evaluate", { expression, awaitPromise, returnByValue, userGesture: true });
  if (result.exceptionDetails) throw new Error(`background_browser_eval_failed:${result.exceptionDetails.text || "exception"}`);
  return returnByValue ? result.result?.value : result.result;
}

function composerExpression() {
  return `document.querySelector('#prompt-textarea') || document.querySelector('div.ProseMirror[contenteditable="true"]') || document.querySelector('div[contenteditable="true"][data-lexical-editor="true"]') || document.querySelector('textarea') || document.querySelector('div[contenteditable="true"]')`;
}

async function waitForDocument(cdp, timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const state = await evaluate(cdp, "document.readyState");
      const href = await evaluate(cdp, "location.href");
      if (state === "complete" && String(href).includes("/g/g-p-")) return;
    } catch {}
    await sleep(500);
  }
  throw new Error("background_project_not_loaded: Project MAJUSTUDIO não carregou no Chrome headless");
}

async function waitForComposer(cdp, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const found = await evaluate(cdp, `Boolean(${composerExpression()})`);
      if (found) return;
      const body = String(await evaluate(cdp, "document.body?.innerText || ''") || "");
      if (/(?:log in|sign up|entrar|criar conta|continue with google|continuar com google)/i.test(body)) {
        throw new Error("background_auth_required: conecte uma vez o perfil do ChatGPT do MAJUSTUDIO com npm run agent:login");
      }
    } catch (error) {
      if (String(error?.message || error).includes("background_auth_required")) throw error;
    }
    await sleep(500);
  }
  throw new Error("background_auth_required: o perfil invisível do MAJUSTUDIO não encontrou o composer; rode npm run agent:login e autentique o ChatGPT uma vez");
}

async function snapshot(cdp) {
  const raw = await evaluate(cdp, `
    (() => {
      const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
      const keys = [];
      const seen = new Set();
      const composer = ${composerExpression()};
      const composerArea = composer ? (composer.closest('form') || composer.parentElement) : null;
      const add = img => {
        if (composerArea?.contains(img) || img.closest('[data-message-author-role="user"]')) return;
        const src = img.currentSrc || img.src || '';
        if (!src || seen.has(src)) return;
        const naturalWidth = img.naturalWidth || img.width || 0;
        const naturalHeight = img.naturalHeight || img.height || 0;
        const rect = img.getBoundingClientRect?.() || { width: 0, height: 0 };
        const generatedAlt = /^(Imagem gerada:|Generated image)/i.test(img.alt || '');
        const renderedLarge = rect.width >= 280 && rect.height >= 280 && rect.width * rect.height >= 100000;
        const naturalLarge = naturalWidth >= 512 && naturalHeight >= 512 && naturalWidth * naturalHeight >= 250000;
        if (!generatedAlt && !(renderedLarge && naturalLarge)) return;
        let key = src;
        try { const u = new URL(src, location.href); key = u.searchParams.get('id') || src; } catch {}
        seen.add(src);
        if (!keys.includes(key)) keys.push(key);
      };
      for (const img of document.querySelectorAll('main img, [role="main"] img, article img, img')) add(img);
      return JSON.stringify({ turnCount: turns.length, imageKeys: keys });
    })()
  `);
  try { return JSON.parse(raw); } catch { return { turnCount: 0, imageKeys: [] }; }
}

async function fileInputObject(cdp) {
  const result = await evaluate(cdp, "document.querySelector('input[type=file]')", { returnByValue: false });
  return result?.objectId || null;
}

async function clickAttachmentUi(cdp) {
  return evaluate(cdp, `
    (() => {
      const text = el => [el.getAttribute?.('aria-label'), el.getAttribute?.('title'), el.textContent].filter(Boolean).join(' ').replace(/\\s+/g,' ').trim();
      const pattern = /attach|anex|adicionar (?:arquivo|foto)|add (?:file|photo)|upload|photos? and files?|arquivos? e fotos?/i;
      const candidates = [...document.querySelectorAll('button,[role="button"],[role="menuitem"]')];
      const hit = candidates.find(el => pattern.test(text(el)));
      if (!hit) return false;
      hit.click();
      return true;
    })()
  `);
}

async function ensureFileInput(cdp, timeoutMs = 8_000) {
  const started = Date.now();
  let clicked = false;
  while (Date.now() - started < timeoutMs) {
    const objectId = await fileInputObject(cdp);
    if (objectId) return objectId;
    if (!clicked || Date.now() - started > 1200) clicked = Boolean(await clickAttachmentUi(cdp)) || clicked;
    await sleep(300);
  }
  throw new Error("background_attachment_input_missing: controle de anexos do ChatGPT não foi encontrado");
}

async function attachmentCount(cdp) {
  const value = await evaluate(cdp, `
    (() => {
      const el = ${composerExpression()};
      const area = el ? (el.closest('form') || el.parentElement?.parentElement || el.parentElement) : document.body;
      if (!area) return 0;
      const candidates = [...area.querySelectorAll('img,[data-testid*="attachment"],[class*="attachment"],[class*="thumbnail"]')];
      const roots = new Set(candidates.map(node => node.closest?.('[data-testid*="attachment"],[class*="attachment"]') || node));
      return roots.size;
    })()
  `);
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

async function attachFiles(cdp, files) {
  for (const file of files) {
    if (!existsSync(file)) throw new Error(`background_attachment_missing: referência não encontrada: ${file}`);
    const before = await attachmentCount(cdp);
    const objectId = await ensureFileInput(cdp);
    await cdp.send("DOM.setFileInputFiles", { files: [path.resolve(file)], objectId });
    await cdp.send("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: "function(){ this.dispatchEvent(new Event('input',{bubbles:true})); this.dispatchEvent(new Event('change',{bubbles:true})); }",
      returnByValue: true,
    });
    const started = Date.now();
    let attached = false;
    while (Date.now() - started < 20_000) {
      await sleep(400);
      if (await attachmentCount(cdp) > before) { attached = true; break; }
    }
    if (!attached) throw new Error(`background_attachment_failed: anexo não apareceu no composer: ${path.basename(file)}`);
  }
}

async function enterPrompt(cdp, text) {
  const result = await evaluate(cdp, `
    (() => {
      const el = ${composerExpression()};
      if (!el) return false;
      el.focus();
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) el.value = '';
      else el.innerHTML = '';
      el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'deleteContentBackward',data:null}));
      return true;
    })()
  `);
  if (!result) throw new Error("background_composer_missing: composer indisponível antes do prompt");
  await cdp.send("Input.insertText", { text });
  await sleep(250);
  const clicked = await evaluate(cdp, `
    (() => {
      const direct = document.querySelector('button[data-testid="send-button"],button[aria-label="Send prompt"],button[aria-label="Enviar prompt"],button[aria-label="Send"],button[aria-label="Enviar"]');
      if (direct && !direct.disabled) { direct.click(); return true; }
      return false;
    })()
  `);
  if (!clicked) {
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  }
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

async function waitForSubmittedUserTurn(cdp, text, baselineTurnCount = 0, timeoutMs = 6_000) {
  const expected = normalizeText(text);
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const raw = await evaluate(cdp, `
      (() => {
        const expected = ${JSON.stringify(expected)};
        const baseline = ${Number(baselineTurnCount || 0)};
        const normalize = value => String(value || '').replace(/\\s+/g,' ').trim();
        const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
        for (let i=turns.length-1;i>=0;i--) {
          const turn = turns[i];
          const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
          if (!user) continue;
          const actual = normalize(user.innerText || user.textContent || '');
          if (actual === expected || actual.includes(expected) || expected.includes(actual)) return turn.getAttribute('data-testid') || '__confirmed_user_turn__';
        }
        if (location.pathname.includes('/c/')) return '__confirmed_by_conversation_url__';
        if (turns.length > baseline) return '__confirmed_by_turn_count__';
        return '';
      })()
    `);
    if (raw) return raw;
    await sleep(250);
  }
  return "__submitted_unconfirmed__";
}

async function generationState(cdp, baselineTurnCount, baselineImageKeys, submittedTurnId) {
  const raw = await evaluate(cdp, `
    (() => {
      const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
      const anchor = ${JSON.stringify(submittedTurnId)};
      const anchorIndex = anchor && !anchor.startsWith('__') ? turns.findIndex(t => t.getAttribute('data-testid') === anchor) : -1;
      const fresh = anchorIndex >= 0 ? turns.slice(anchorIndex + 1) : turns.slice(${Number(baselineTurnCount || 0)});
      const texts = [];
      const images = [];
      const seenSrc = new Set();
      const seenKeys = new Set();
      const addImage = img => {
        const src = img.currentSrc || img.src || '';
        if (!src || seenSrc.has(src)) return;
        const naturalWidth = img.naturalWidth || img.width || 0;
        const naturalHeight = img.naturalHeight || img.height || 0;
        const rect = img.getBoundingClientRect?.() || { width: 0, height: 0 };
        const generatedAlt = /^(Imagem gerada:|Generated image)/i.test(img.alt || '');
        const renderedLarge = rect.width >= 280 && rect.height >= 280 && rect.width * rect.height >= 100000;
        const naturalLarge = naturalWidth >= 512 && naturalHeight >= 512 && naturalWidth * naturalHeight >= 250000;
        if (!generatedAlt && !(renderedLarge && naturalLarge)) return;
        let key = src;
        try { const u = new URL(src, location.href); key = u.searchParams.get('id') || src; } catch {}
        seenSrc.add(src);
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        images.push({ src, key });
      };
      for (const turn of fresh) {
        const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
        if (user) continue;
        const assistant = turn.matches?.('[data-message-author-role="assistant"]') ? turn : turn.querySelector?.('[data-message-author-role="assistant"]');
        const root = assistant || turn;
        const text = (root.innerText || '').trim();
        if (text) texts.push(text);
        for (const img of root.querySelectorAll('img')) addImage(img);
      }
      const composer = ${composerExpression()};
      const composerArea = composer ? (composer.closest('form') || composer.parentElement) : null;
      for (const img of document.querySelectorAll('main img,[role="main"] img,article img,img')) {
        if (composerArea?.contains(img) || img.closest('[data-message-author-role="user"]')) continue;
        addImage(img);
      }
      const baseline = ${JSON.stringify(baselineImageKeys || [])};
      const newImages = images.filter(img => !baseline.includes(img.key));
      const main = document.querySelector('main,[role="main"]');
      return JSON.stringify({ freshTurnCount:fresh.length, assistantText:texts.join('\\n'), pageText:(main?.innerText || '').trim(), newImages });
    })()
  `);
  try { return JSON.parse(raw); } catch { return { freshTurnCount: 0, assistantText: "", pageText: "", newImages: [] }; }
}

function isRefusal(text) {
  return /(?:não\s+(?:posso|consigo)|nao\s+(?:posso|consigo)|não foi possível|nao foi possivel|falha ao gerar|sistema de segurança|safety|policy|bloquead[oa]s?|não posso ajudar|nao posso ajudar)/i.test(String(text || ""));
}

function isProviderFailurePage(text) {
  return /(?:tentativas?\s+(?:foram\s+)?bloquead[oa]s?|não foi possível gerar|nao foi possivel gerar|falha(?:ram)?\s+(?:ao|na)\s+gera(?:r|ção)|image generation failed|generation failed|blocked by (?:the )?system)/i.test(String(text || ""));
}

function detectImageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return { extension: ".png", mimeType: "image/png" };
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { extension: ".jpg", mimeType: "image/jpeg" };
  if (bytes.length >= 12 && bytes.subarray(0,4).toString("ascii") === "RIFF" && bytes.subarray(8,12).toString("ascii") === "WEBP") return { extension: ".webp", mimeType: "image/webp" };
  if (bytes.length >= 12 && bytes.subarray(4,8).toString("ascii") === "ftyp") {
    const brand = bytes.subarray(8,12).toString("ascii");
    if (brand === "avif" || brand === "avis") return { extension: ".avif", mimeType: "image/avif" };
  }
  throw new Error("download: formato da imagem gerada não reconhecido");
}

async function fetchImage(cdp, src) {
  const raw = await evaluate(cdp, `
    (async () => {
      const response = await fetch(${JSON.stringify(src)}, { credentials:'include' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = '';
      const chunk = 0x8000;
      for (let i=0;i<bytes.length;i+=chunk) binary += String.fromCharCode(...bytes.subarray(i,i+chunk));
      return JSON.stringify({ mimeType: response.headers.get('content-type') || '', data: btoa(binary) });
    })()
  `, { awaitPromise: true });
  const payload = JSON.parse(raw);
  const bytes = Buffer.from(payload.data || "", "base64");
  if (bytes.length < MIN_IMAGE_BYTES) throw new Error(`download: imagem retornada pequena demais (${bytes.length} bytes)`);
  return bytes;
}

async function saveGeneratedImage(cdp, src, destDir, index) {
  mkdirSync(destDir, { recursive: true });
  const bytes = await fetchImage(cdp, src);
  const type = detectImageType(bytes);
  const file = path.join(destDir, `maju-${Date.now()}-${String(index + 1).padStart(2,"0")}${type.extension}`);
  writeFileSync(file, bytes);
  return file;
}

export function probeBrowser() {
  const bin = chromeBinary();
  const chrome = existsSync(bin);
  return {
    ok: chrome,
    chrome,
    background: true,
    profileReady: profileReady(),
    projectName: projectName(),
    projectUrl: generationRootUrl(),
    detail: !chrome ? "Google Chrome não encontrado" : profileReady() ? "Chrome invisível do MAJUSTUDIO pronto" : "Chrome invisível criado; autenticação do ChatGPT será validada na primeira geração",
  };
}

export function probeGenerationTarget() {
  const browser = probeBrowser();
  return {
    ok: browser.ok,
    deferred: true,
    project: false,
    projectName: browser.projectName || projectName(),
    browser,
    detail: browser.ok ? "Aguardando geração · execução 100% em segundo plano" : browser.detail,
  };
}

async function generateImagesInChatGPT({ text, files = [], destDir, expectedCount = 1, timeoutMs = 320_000, onSubmitted, onImageDetected, onDownloadStarted }) {
  if (!Number.isInteger(expectedCount) || expectedCount < 1) throw new Error("expectedCount inválido");
  const browser = await startBackgroundChrome();
  let page = null;
  try {
    page = await createProjectPage();
    await waitForDocument(page.cdp);
    await waitForComposer(page.cdp);
    const baseline = await snapshot(page.cdp);
    await attachFiles(page.cdp, files);
    await enterPrompt(page.cdp, text);
    onSubmitted?.();
    const submittedTurnId = await waitForSubmittedUserTurn(page.cdp, text, baseline.turnCount || 0);

    const started = Date.now();
    const paths = [];
    const downloadedKeys = new Set();
    while (Date.now() - started < timeoutMs) {
      const state = await generationState(page.cdp, baseline.turnCount || 0, baseline.imageKeys || [], submittedTurnId);
      const freshImages = Array.isArray(state.newImages) ? state.newImages : [];
      for (const image of freshImages) {
        if (!image?.src || !image?.key || downloadedKeys.has(image.key)) continue;
        downloadedKeys.add(image.key);
        onImageDetected?.(downloadedKeys.size);
        onDownloadStarted?.(paths.length + 1);
        paths.push(await saveGeneratedImage(page.cdp, image.src, destDir, paths.length));
        if (paths.length >= expectedCount) return paths.slice(0, expectedCount);
      }
      const failureText = `${state.assistantText || ""}\n${state.pageText || ""}`;
      if (isProviderFailurePage(failureText) && paths.length < expectedCount) throw new Error(`provider_generation_failed: ${failureText.replace(/\s+/g," ").slice(0,600)}`);
      if (state.freshTurnCount > 0 && isRefusal(state.assistantText) && paths.length < expectedCount) throw new Error(`provider_refusal: ${String(state.assistantText).replace(/\s+/g," ").slice(0,500)}`);
      await sleep(1200);
    }
    throw new Error(`timeout: tempo esgotado esperando ${expectedCount} imagem(ns); recebidas ${paths.length}`);
  } finally {
    await closeProjectPage(page);
    await stopBackgroundChrome(browser);
  }
}

export async function generateInChatGPT(options) {
  const results = await generateImagesInChatGPT({ ...options, expectedCount: 1 });
  return results[0];
}

export async function generateBatchInChatGPT(options) {
  return generateImagesInChatGPT(options);
}
