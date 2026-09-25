import http from "node:http";
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const DOWNLOADS_DIR = path.join(os.homedir(), "Downloads");
const STATE_DIR = path.join(os.homedir(), ".majustudio");
const PROJECT_CACHE_PATH = path.join(STATE_DIR, "chatgpt-project.json");
const MIN_IMAGE_BYTES = 40 * 1024;
const ROOT_URL = "https://chatgpt.com/";
const sharedFiles = new Map();
let shareServer = null;
let shareServerPort = 0;
let generationWindowId = null;
let generationTabId = null;

function runAppleScript(source) {
  const result = spawnSync("osascript", ["-e", source], { encoding: "utf8" });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "osascript falhou").trim());
  return (result.stdout || "").trim();
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function projectName() {
  return String(process.env.CHATGPT_MAJU_PROJECT_NAME || "MAJU Generation").trim() || "MAJU Generation";
}

function normalize(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");
}

function readProjectCache() {
  try {
    const parsed = JSON.parse(readFileSync(PROJECT_CACHE_PATH, "utf8"));
    if (parsed?.name === projectName() && typeof parsed?.url === "string" && parsed.url.startsWith("https://chatgpt.com/")) return parsed.url;
  } catch {}
  return null;
}

function writeProjectCache(url) {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(PROJECT_CACHE_PATH, JSON.stringify({ name: projectName(), url, updatedAt: new Date().toISOString() }, null, 2));
}

function mimeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".avif") return "image/avif";
  if (ext === ".gif") return "image/gif";
  return "image/png";
}

async function ensureShareServer() {
  if (shareServer && shareServerPort) return shareServerPort;
  shareServer = http.createServer((req, res) => {
    const origin = String(req.headers.origin || "");
    res.setHeader("Access-Control-Allow-Origin", origin === "https://chatgpt.com" ? origin : "https://chatgpt.com");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }
    const match = String(req.url || "").match(/^\/asset\/([a-f0-9-]+)$/i);
    const entry = match ? sharedFiles.get(match[1]) : null;
    if (!entry || !existsSync(entry.filePath)) {
      res.statusCode = 404;
      res.end("not found");
      return;
    }
    res.setHeader("Content-Type", entry.mimeType);
    createReadStream(entry.filePath).pipe(res);
  });
  await new Promise((resolve, reject) => {
    shareServer.once("error", reject);
    shareServer.listen(0, "127.0.0.1", () => {
      shareServer.off("error", reject);
      resolve();
    });
  });
  shareServerPort = Number(shareServer.address()?.port || 0);
  if (!shareServerPort) throw new Error("não foi possível iniciar o transporte local de anexos");
  shareServer.unref?.();
  return shareServerPort;
}

async function shareFile(filePath) {
  const port = await ensureShareServer();
  const token = crypto.randomUUID();
  sharedFiles.set(token, { filePath, mimeType: mimeForFile(filePath), name: path.basename(filePath) });
  return {
    url: `http://127.0.0.1:${port}/asset/${token}`,
    name: path.basename(filePath),
    mimeType: mimeForFile(filePath),
    release: () => sharedFiles.delete(token),
  };
}

function chromeGenerationTabExists() {
  if (!generationWindowId || !generationTabId) return false;
  try {
    return runAppleScript(`
      tell application "Google Chrome"
        if not (exists window id ${Number(generationWindowId)}) then return false
        tell window id ${Number(generationWindowId)}
          repeat with t in tabs
            if (id of t) is ${Number(generationTabId)} then return true
          end repeat
        end tell
        return false
      end tell
    `) === "true";
  } catch {
    return false;
  }
}

function ensureGenerationTab(url = ROOT_URL) {
  if (!chromeGenerationTabExists()) {
    const raw = runAppleScript(`
      tell application "Google Chrome"
        if not (exists window 1) then error "Google Chrome precisa estar aberto e autenticado"
        set w to window 1
        set t to make new tab at end of tabs of w with properties {URL:${JSON.stringify(url)}}
        return (id of w as text) & ":" & (id of t as text)
      end tell
    `);
    const [windowId, tabId] = raw.split(":").map(Number);
    generationWindowId = windowId;
    generationTabId = tabId;
    if (!Number.isFinite(generationWindowId) || !Number.isFinite(generationTabId)) {
      generationWindowId = null;
      generationTabId = null;
      throw new Error("não foi possível criar a aba de geração em segundo plano");
    }
    return;
  }
  runAppleScript(`
    tell application "Google Chrome"
      tell window id ${Number(generationWindowId)}
        repeat with t in tabs
          if (id of t) is ${Number(generationTabId)} then
            set URL of t to ${JSON.stringify(url)}
            return
          end if
        end repeat
      end tell
    end tell
  `);
}

function generationChromeEval(js) {
  if (!chromeGenerationTabExists()) throw new Error("aba de geração em segundo plano não encontrada");
  return runAppleScript(`
    tell application "Google Chrome"
      tell window id ${Number(generationWindowId)}
        repeat with t in tabs
          if (id of t) is ${Number(generationTabId)} then
            return execute javascript ${JSON.stringify(js)} in t
          end if
        end repeat
      end tell
      error "aba de geração em segundo plano não encontrada"
    end tell
  `);
}

function waitReady(timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const href = generationChromeEval("location.href");
      const ready = generationChromeEval("document.readyState");
      if (href.includes("chatgpt.com") && ready === "complete") return href;
    } catch {}
    sleepSync(800);
  }
  throw new Error("ChatGPT não carregou na sessão em segundo plano");
}

function navigate(url) {
  generationChromeEval(`location.href = ${JSON.stringify(url)}; 'ok'`);
  sleepSync(700);
  return waitReady();
}

function projectEntryAction(name) {
  return generationChromeEval(`
    (() => {
      const target = ${JSON.stringify(normalize(name))};
      const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
      const visible = el => {
        const rect = el.getBoundingClientRect?.();
        const style = getComputedStyle(el);
        return !!rect && rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
      };
      const labelOf = el => normalize(
        (el.innerText || el.textContent || '') + ' ' +
        (el.getAttribute?.('aria-label') || '') + ' ' +
        (el.getAttribute?.('title') || '')
      );
      const nodes = [...document.querySelectorAll('a[href], button, [role="link"], [role="button"]')]
        .filter(visible)
        .filter(el => {
          const label = labelOf(el);
          return label === target || label.startsWith(target + ' ') || label.endsWith(' ' + target);
        })
        .sort((a, b) => labelOf(a).length - labelOf(b).length);
      const candidate = nodes[0];
      if (!candidate) return '';
      const anchor = candidate.matches?.('a[href]') ? candidate : candidate.closest?.('a[href]') || candidate.querySelector?.('a[href]');
      const href = anchor?.href || '';
      if (href.startsWith('https://chatgpt.com/') && href !== 'https://chatgpt.com/') return 'href:' + href;
      candidate.click();
      return 'clicked';
    })()
  `);
}

function exposeProjectsIfNeeded() {
  try {
    generationChromeEval(`
      (() => {
        const controls = [...document.querySelectorAll('button, [role="button"]')];
        const trigger = controls.find(el => /projects|projetos/i.test((el.getAttribute('aria-label') || '') + ' ' + (el.innerText || '')));
        if (trigger) trigger.click();
        return 'ok';
      })()
    `);
  } catch {}
  sleepSync(500);
}

function composerExists() {
  try {
    return generationChromeEval(`Boolean(document.querySelector('#prompt-textarea') || document.querySelector("div[contenteditable='true']") || document.querySelector('textarea'))`) === "true";
  } catch {
    return false;
  }
}

function projectPageLooksValid(name) {
  try {
    const raw = generationChromeEval(`
      (() => {
        const wanted = ${JSON.stringify(normalize(name))};
        const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
        const body = normalize(document.body?.innerText || '');
        const composer = Boolean(document.querySelector('#prompt-textarea') || document.querySelector("div[contenteditable='true']") || document.querySelector('textarea'));
        const pathname = String(location.pathname || '');
        const projectRoute = /\\/g\\/g-p-|\\/project/i.test(pathname);
        const candidates = [...document.querySelectorAll('a[href], button, [role="link"], [role="button"]')];
        const selected = candidates.some(el => {
          const label = normalize((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || ''));
          if (!(label === wanted || label.startsWith(wanted + ' ') || label.endsWith(' ' + wanted))) return false;
          const state = String(el.getAttribute('aria-current') || el.getAttribute('data-state') || el.getAttribute('data-active') || '').toLowerCase();
          const parentState = String(el.parentElement?.getAttribute?.('aria-current') || el.parentElement?.getAttribute?.('data-state') || el.parentElement?.getAttribute?.('data-active') || '').toLowerCase();
          return /page|active|true|selected/.test(state + ' ' + parentState);
        });
        return String(composer && body.includes(wanted) && (projectRoute || selected));
      })()
    `);
    return raw === "true";
  } catch {
    return false;
  }
}

function waitForProjectContext(name, timeoutMs = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const href = generationChromeEval("location.href");
      if (projectPageLooksValid(name)) return href;
    } catch {}
    sleepSync(400);
  }
  return "";
}

function resolveProjectUrl() {
  const name = projectName();
  const cached = readProjectCache();
  if (cached) {
    try {
      navigate(cached);
      if (projectPageLooksValid(name)) return cached;
    } catch {}
  }

  navigate(ROOT_URL);
  exposeProjectsIfNeeded();
  let action = projectEntryAction(name);
  if (!action) {
    sleepSync(1200);
    exposeProjectsIfNeeded();
    action = projectEntryAction(name);
  }
  if (!action) throw new Error(`project_not_found:${name}`);

  if (action.startsWith("href:")) {
    navigate(action.slice(5));
  } else if (action === "clicked") {
    const clickedUrl = waitForProjectContext(name);
    if (!clickedUrl) throw new Error(`project_not_found:${name}`);
  }

  const href = generationChromeEval("location.href");
  if (!projectPageLooksValid(name)) throw new Error(`project_not_found:${name}`);
  writeProjectCache(href);
  return href;
}

function openFreshProjectChat() {
  ensureGenerationTab(ROOT_URL);
  waitReady();
  const url = resolveProjectUrl();
  navigate(url);
  const started = Date.now();
  while (Date.now() - started < 30_000) {
    if (composerExists()) return url;
    sleepSync(500);
  }
  throw new Error(`project_composer_not_found:${projectName()}`);
}

function focusComposer() {
  return generationChromeEval(`
    (() => {
      const el = document.querySelector('#prompt-textarea') || document.querySelector("div[contenteditable='true']") || document.querySelector('textarea');
      if (!el) return 'no-composer';
      el.focus();
      return 'ok';
    })()
  `);
}

function waitForComposer(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { if (focusComposer() === "ok") return; } catch {}
    sleepSync(500);
  }
  throw new Error("composer do ChatGPT não apareceu");
}

function attachmentCount() {
  try {
    const raw = generationChromeEval(`
      (() => {
        const composer = document.querySelector('#prompt-textarea') || document.querySelector("div[contenteditable='true']") || document.querySelector('textarea');
        const area = composer ? (composer.closest('form') || composer.parentElement) : document.body;
        if (!area) return '0';
        return String(area.querySelectorAll('img, [data-testid*="attachment"], [class*="attachment"], [class*="thumbnail"]').length);
      })()
    `);
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function ensureFileInput() {
  const started = Date.now();
  while (Date.now() - started < 10_000) {
    const state = generationChromeEval(`
      (() => {
        if (document.querySelector('input[type="file"]')) return 'ready';
        const buttons = [...document.querySelectorAll('button')];
        const trigger = buttons.find(button => /attach|upload|arquivo|adicionar|anex/i.test((button.getAttribute('aria-label') || '') + ' ' + (button.innerText || '')));
        if (trigger) { trigger.click(); return 'clicked'; }
        return 'missing';
      })()
    `);
    if (state === "ready") return;
    sleepSync(350);
  }
  throw new Error("controle de anexo do ChatGPT não apareceu");
}

async function attachFile(filePath) {
  if (!existsSync(filePath)) throw new Error(`referência não encontrada: ${filePath}`);
  ensureFileInput();
  const before = attachmentCount();
  const shared = await shareFile(filePath);
  const statusKey = `__majuUpload_${crypto.randomUUID().replace(/-/g, "")}`;
  try {
    generationChromeEval(`
      (() => {
        window[${JSON.stringify(statusKey)}] = 'pending';
        (async () => {
          try {
            const input = document.querySelector('input[type="file"]');
            if (!input) throw new Error('file-input-missing');
            const response = await fetch(${JSON.stringify(shared.url)}, { cache: 'no-store' });
            if (!response.ok) throw new Error('local-file-http-' + response.status);
            const blob = await response.blob();
            const file = new File([blob], ${JSON.stringify(shared.name)}, { type: ${JSON.stringify(shared.mimeType)} });
            const transfer = new DataTransfer();
            transfer.items.add(file);
            input.files = transfer.files;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            window[${JSON.stringify(statusKey)}] = 'ok';
          } catch (error) {
            window[${JSON.stringify(statusKey)}] = 'error:' + (error?.message || String(error));
          }
        })();
        return 'started';
      })()
    `);

    const started = Date.now();
    let completed = false;
    while (Date.now() - started < 20_000) {
      sleepSync(400);
      const status = generationChromeEval(`String(window[${JSON.stringify(statusKey)}] || '')`);
      if (status === "ok") { completed = true; break; }
      if (status.startsWith("error:")) throw new Error(`falha ao anexar ${path.basename(filePath)}: ${status.slice(6)}`);
    }
    if (!completed) throw new Error(`timeout ao anexar ${path.basename(filePath)}`);

    const waitAttachment = Date.now();
    while (Date.now() - waitAttachment < 15_000) {
      if (attachmentCount() > before) return;
      sleepSync(400);
    }
    throw new Error(`anexo não apareceu no ChatGPT: ${path.basename(filePath)}`);
  } finally {
    shared.release();
    try { generationChromeEval(`delete window[${JSON.stringify(statusKey)}]; 'ok'`); } catch {}
  }
}

function setComposerText(text) {
  const result = generationChromeEval(`
    (() => {
      const el = document.querySelector('#prompt-textarea') || document.querySelector("div[contenteditable='true']") || document.querySelector('textarea');
      if (!el) return 'no-composer';
      el.focus();
      const value = ${JSON.stringify(text)};
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
        if (setter) setter.call(el, value); else el.value = value;
      } else {
        el.innerHTML = '';
        el.textContent = value;
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return 'ok';
    })()
  `);
  if (result !== "ok") throw new Error("não foi possível preencher o prompt em segundo plano");
}

function submitComposer() {
  const started = Date.now();
  while (Date.now() - started < 15_000) {
    const result = generationChromeEval(`
      (() => {
        const buttons = [...document.querySelectorAll('button')];
        const send = document.querySelector('button[data-testid="send-button"]') || buttons.find(button => /send|enviar/i.test((button.getAttribute('aria-label') || '') + ' ' + (button.innerText || '')));
        if (!send || send.disabled) return 'waiting';
        send.click();
        return 'sent';
      })()
    `);
    if (result === "sent") return;
    sleepSync(300);
  }
  throw new Error("botão de envio do ChatGPT não ficou disponível");
}

function snapshot() {
  try {
    return JSON.parse(generationChromeEval(`
      (() => {
        const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
        const imageKeys = [];
        for (const img of document.querySelectorAll('img[alt^="Imagem gerada:"], img[alt^="Generated image"]')) {
          const src = img.currentSrc || img.src || '';
          if (!src) continue;
          let key = src;
          try { const u = new URL(src, location.href); key = u.searchParams.get('id') || src; } catch {}
          if (!imageKeys.includes(key)) imageKeys.push(key);
        }
        return JSON.stringify({ turnCount: turns.length, imageKeys });
      })()
    `));
  } catch {
    return { turnCount: 0, imageKeys: [] };
  }
}

function confirmSubmittedTurn(text, timeoutMs = 20_000) {
  const expected = String(text).replace(/\s+/g, " ").trim();
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const raw = generationChromeEval(`
        (() => {
          const expected = ${JSON.stringify(expected)};
          const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim();
          const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
          for (let i = turns.length - 1; i >= 0; i--) {
            const turn = turns[i];
            const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
            if (!user) continue;
            const actual = normalize(user.innerText);
            if (actual !== expected && !actual.includes(expected) && !expected.includes(actual)) continue;
            return turn.getAttribute('data-testid') || '';
          }
          return '';
        })()
      `);
      if (raw) return raw;
    } catch {}
    sleepSync(250);
  }
  throw new Error("não consegui confirmar o prompt enviado ao ChatGPT");
}

function currentState({ baselineTurnCount, baselineImageKeys, submittedTurnId }) {
  try {
    return JSON.parse(generationChromeEval(`
      (() => {
        const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
        const anchor = ${JSON.stringify(submittedTurnId)};
        const anchorIndex = anchor ? turns.findIndex(t => t.getAttribute('data-testid') === anchor) : -1;
        const fresh = anchorIndex >= 0 ? turns.slice(anchorIndex + 1) : turns.slice(${baselineTurnCount});
        const texts = [];
        const images = [];
        for (const turn of fresh) {
          const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
          if (user) continue;
          const assistant = turn.matches?.('[data-message-author-role="assistant"]') ? turn : turn.querySelector?.('[data-message-author-role="assistant"]');
          const root = assistant || turn;
          const text = (root.innerText || '').trim();
          if (text) texts.push(text);
          for (const img of root.querySelectorAll('img')) {
            const src = img.currentSrc || img.src || '';
            const width = img.naturalWidth || img.width || 0;
            const height = img.naturalHeight || img.height || 0;
            if (!src) continue;
            if (!/^(Imagem gerada:|Generated image)/i.test(img.alt || '') && !(width >= 256 && height >= 256 && width * height >= 120000)) continue;
            let key = src;
            try { const u = new URL(src, location.href); key = u.searchParams.get('id') || src; } catch {}
            images.push({ src, key });
          }
        }
        const baseline = ${JSON.stringify(baselineImageKeys)};
        const newImage = images.find(img => !baseline.includes(img.key)) || null;
        return JSON.stringify({ freshTurnCount: fresh.length, assistantText: texts.join('\\n'), newImage });
      })()
    `));
  } catch {
    return { freshTurnCount: 0, assistantText: "", newImage: null };
  }
}

function isRefusal(text) {
  return /(?:não\s+(?:posso|consigo)|nao\s+(?:posso|consigo)|não foi possível|nao foi possivel|falha ao gerar|sistema de segurança|safety|policy|bloquead[oa]|não posso ajudar|nao posso ajudar)/i.test(String(text || ""));
}

function startDownload(src, filename) {
  return generationChromeEval(`
    (() => {
      fetch(${JSON.stringify(src)}, { credentials: 'include' })
        .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.blob(); })
        .then(blob => {
          const objectUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objectUrl;
          a.download = ${JSON.stringify(filename)};
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
        });
      return '__STARTED__';
    })()
  `);
}

export function probeBrowser() {
  try {
    const chrome = runAppleScript(`tell application "System Events" to return exists process "Google Chrome"`) === "true";
    return {
      ok: chrome,
      chrome,
      background: true,
      projectName: projectName(),
      detail: chrome ? `Chrome disponível · Project ${projectName()}` : "Google Chrome não está aberto",
    };
  } catch (error) {
    return { ok: false, chrome: false, background: true, projectName: projectName(), detail: error instanceof Error ? error.message : String(error) };
  }
}

export function probeGenerationTarget() {
  try {
    const chrome = runAppleScript(`tell application "System Events" to return exists process "Google Chrome"`) === "true";
    if (!chrome) return { ok: false, project: false, projectName: projectName(), detail: "Google Chrome não está aberto" };

    ensureGenerationTab(ROOT_URL);
    waitReady();
    const url = resolveProjectUrl();
    navigate(url);
    if (!projectPageLooksValid(projectName()) || !composerExists()) {
      return { ok: false, project: false, projectName: projectName(), detail: `Projeto ChatGPT inválido ou sem composer: ${projectName()}` };
    }
    return { ok: true, project: true, projectName: projectName(), detail: `Project ${projectName()} validado` };
  } catch (error) {
    return { ok: false, project: false, projectName: projectName(), detail: error instanceof Error ? error.message : String(error) };
  }
}

export async function generateInChatGPT({ text, files = [], destDir, timeoutMs = 320_000, onSubmitted }) {
  mkdirSync(destDir, { recursive: true });
  openFreshProjectChat();
  waitForComposer();
  const baseline = snapshot();

  for (const file of files) {
    await attachFile(file);
    sleepSync(350);
  }

  setComposerText(text);
  sleepSync(250);
  submitComposer();
  const submittedTurnId = confirmSubmittedTurn(text);
  onSubmitted?.();

  const started = Date.now();
  let downloadPath = "";
  let detectedKey = "";

  while (Date.now() - started < timeoutMs) {
    if (downloadPath && existsSync(downloadPath)) {
      try {
        if (statSync(downloadPath).size >= MIN_IMAGE_BYTES) {
          const dest = path.join(destDir, `maju-${Date.now()}.png`);
          copyFileSync(downloadPath, dest);
          try { unlinkSync(downloadPath); } catch {}
          return dest;
        }
      } catch {}
    }

    const state = currentState({ baselineTurnCount: baseline.turnCount || 0, baselineImageKeys: baseline.imageKeys || [], submittedTurnId });
    if (state.newImage?.src && state.newImage.key && state.newImage.key !== detectedKey) {
      detectedKey = state.newImage.key;
      const filename = `majustudio-agent-${Date.now()}.png`;
      downloadPath = path.join(DOWNLOADS_DIR, filename);
      if (startDownload(state.newImage.src, filename) !== "__STARTED__") throw new Error("falha ao iniciar download da imagem");
    } else if (state.freshTurnCount > 0 && isRefusal(state.assistantText)) {
      throw new Error(`provider_refusal: ${String(state.assistantText).replace(/\s+/g, " ").slice(0, 500)}`);
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }

  throw new Error("timeout: tempo esgotado esperando a imagem gerada");
}
