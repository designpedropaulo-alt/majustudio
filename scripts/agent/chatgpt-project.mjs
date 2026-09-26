import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const DOWNLOADS_DIR = path.join(os.homedir(), "Downloads");
const MIN_IMAGE_BYTES = 40 * 1024;
const DEFAULT_PROJECT_URL = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";
const AGENT_TAB_MARKER = "__MAJUSTUDIO_GENERATION_TAB_V1__";
const BASE64_CHUNK_SIZE = 24_000;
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

function projectUrl() {
  const raw = String(process.env.CHATGPT_MAJU_PROJECT_URL || DEFAULT_PROJECT_URL).trim() || DEFAULT_PROJECT_URL;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("CHATGPT_MAJU_PROJECT_URL inválida");
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "chatgpt.com") throw new Error("CHATGPT_MAJU_PROJECT_URL deve apontar para https://chatgpt.com");
  if (!/\/g\/g-p-[a-z0-9]+\/project\/?$/i.test(parsed.pathname)) throw new Error("CHATGPT_MAJU_PROJECT_URL deve ser o link direto do Project");
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\/$/, "");
}

function projectKey() {
  const match = projectUrl().match(/\/g\/(g-p-[a-z0-9]+)\/project$/i);
  if (!match) throw new Error("não foi possível extrair o ID do Project");
  return match[1];
}

function mimeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".avif") return "image/avif";
  if (ext === ".gif") return "image/gif";
  return "image/png";
}

function chromeRunning() {
  return runAppleScript(`tell application "System Events" to return exists process "Google Chrome"`) === "true";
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

function recoverGenerationTab() {
  if (chromeGenerationTabExists()) return true;
  generationWindowId = null;
  generationTabId = null;
  if (!chromeRunning()) return false;
  try {
    const raw = runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          repeat with t in tabs of w
            try
              set marker to execute javascript ${JSON.stringify(`sessionStorage.getItem(${JSON.stringify(AGENT_TAB_MARKER)}) || ''`)} in t
              if marker is "1" then return (id of w as text) & ":" & (id of t as text)
            end try
          end repeat
        end repeat
        return ""
      end tell
    `);
    if (!raw) return false;
    const [windowId, tabId] = raw.split(":").map(Number);
    if (!Number.isFinite(windowId) || !Number.isFinite(tabId)) return false;
    generationWindowId = windowId;
    generationTabId = tabId;
    return true;
  } catch {
    return false;
  }
}

function generationChromeEval(js) {
  if (!recoverGenerationTab()) throw new Error("aba MAJU do Agent não encontrada");
  return runAppleScript(`
    tell application "Google Chrome"
      tell window id ${Number(generationWindowId)}
        repeat with t in tabs
          if (id of t) is ${Number(generationTabId)} then
            return execute javascript ${JSON.stringify(js)} in t
          end if
        end repeat
      end tell
      error "aba MAJU do Agent não encontrada"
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
    sleepSync(700);
  }
  throw new Error("ChatGPT não carregou na aba MAJU do Agent");
}

function markGenerationTab() {
  generationChromeEval(`sessionStorage.setItem(${JSON.stringify(AGENT_TAB_MARKER)}, '1'); 'ok'`);
}

function createGenerationTab(url) {
  if (!chromeRunning()) throw new Error("Google Chrome precisa estar aberto e autenticado");
  const raw = runAppleScript(`
    tell application "Google Chrome"
      if not (exists window 1) then error "Google Chrome precisa estar aberto e autenticado"
      set w to window 1
      set previousIndex to active tab index of w
      set t to make new tab at end of tabs of w with properties {URL:${JSON.stringify(url)}}
      set createdId to id of t
      try
        set active tab index of w to previousIndex
      end try
      return (id of w as text) & ":" & (createdId as text)
    end tell
  `);
  const [windowId, tabId] = raw.split(":").map(Number);
  if (!Number.isFinite(windowId) || !Number.isFinite(tabId)) throw new Error("não foi possível criar a aba MAJU do Agent");
  generationWindowId = windowId;
  generationTabId = tabId;
  waitReady();
  markGenerationTab();
}

function ensureGenerationTab(url = projectUrl()) {
  if (!recoverGenerationTab()) {
    createGenerationTab(url);
    return;
  }
  const current = generationChromeEval("location.href");
  if (!current.includes(projectKey())) {
    generationChromeEval(`location.href = ${JSON.stringify(url)}; 'ok'`);
    waitReady();
  }
  markGenerationTab();
}

function navigate(url) {
  ensureGenerationTab(url);
  const current = generationChromeEval("location.href");
  if (current === url || current === `${url}/`) return current;
  generationChromeEval(`location.href = ${JSON.stringify(url)}; 'ok'`);
  sleepSync(500);
  const href = waitReady();
  markGenerationTab();
  return href;
}

function composerExpression() {
  return `document.querySelector('#prompt-textarea') || document.querySelector('div.ProseMirror[contenteditable="true"]') || document.querySelector('div[contenteditable="true"][data-lexical-editor="true"]') || document.querySelector('textarea') || document.querySelector('div[contenteditable="true"]')`;
}

function composerExists() {
  try {
    return generationChromeEval(`Boolean(${composerExpression()})`) === "true";
  } catch {
    return false;
  }
}

function waitForComposer(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (composerExists()) return;
    sleepSync(400);
  }
  throw new Error("composer do ChatGPT não apareceu dentro do Project MAJU");
}

function ensureProjectContext() {
  const href = generationChromeEval("location.href");
  if (!href.includes(projectKey())) throw new Error(`project_url_not_active:${projectName()}`);
  return href;
}

function openFreshProjectChat() {
  ensureGenerationTab(projectUrl());
  navigate(projectUrl());
  waitForComposer();
  return ensureProjectContext();
}

function attachmentCount() {
  try {
    const raw = generationChromeEval(`
      (() => {
        const composer = ${composerExpression()};
        const area = composer ? (composer.closest('form') || composer.parentElement) : document.body;
        if (!area) return '0';
        return String(area.querySelectorAll('[data-testid*="attachment"], [data-testid*="file"], [class*="attachment"], [class*="thumbnail"], img').length);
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
  while (Date.now() - started < 12_000) {
    const state = generationChromeEval(`
      (() => {
        if (document.querySelector('input[type="file"]')) return 'ready';
        const controls = [...document.querySelectorAll('button, [role="button"], [role="menuitem"]')];
        const trigger = controls.find(button => /attach|upload|arquivo|adicionar|anex|photos?|files?/i.test((button.getAttribute('aria-label') || '') + ' ' + (button.innerText || '')));
        if (trigger) { trigger.click(); return 'clicked'; }
        return 'missing';
      })()
    `);
    if (state === "ready") return;
    sleepSync(350);
  }
  throw new Error("controle de anexo do ChatGPT não apareceu");
}

function attachmentReady(fileName, before) {
  try {
    const raw = generationChromeEval(`
      (() => {
        const name = ${JSON.stringify(fileName)};
        const composer = ${composerExpression()};
        const area = composer ? (composer.closest('form') || composer.parentElement) : document.body;
        if (!area) return 'false';
        const count = area.querySelectorAll('[data-testid*="attachment"], [data-testid*="file"], [class*="attachment"], [class*="thumbnail"], img').length;
        const text = area.innerText || '';
        return String(count > ${Number(before)} || text.includes(name));
      })()
    `);
    return raw === "true";
  } catch {
    return false;
  }
}

async function attachFile(filePath) {
  if (!existsSync(filePath)) throw new Error(`referência não encontrada: ${filePath}`);
  ensureFileInput();
  const before = attachmentCount();
  const fileName = path.basename(filePath);
  const mimeType = mimeForFile(filePath);
  const encoded = readFileSync(filePath).toString("base64");
  const dataKey = `__majuFile_${crypto.randomUUID().replace(/-/g, "")}`;
  try {
    generationChromeEval(`window[${JSON.stringify(dataKey)}] = ''; 'ok'`);
    for (let offset = 0; offset < encoded.length; offset += BASE64_CHUNK_SIZE) {
      const chunk = encoded.slice(offset, offset + BASE64_CHUNK_SIZE);
      const result = generationChromeEval(`window[${JSON.stringify(dataKey)}] += ${JSON.stringify(chunk)}; 'ok'`);
      if (result !== "ok") throw new Error(`falha ao preparar anexo ${fileName}`);
    }

    const result = generationChromeEval(`
      (() => {
        try {
          const input = document.querySelector('input[type="file"]');
          if (!input) return 'error:file-input-missing';
          const binary = atob(window[${JSON.stringify(dataKey)}] || '');
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
          const file = new File([bytes], ${JSON.stringify(fileName)}, { type: ${JSON.stringify(mimeType)} });
          const transfer = new DataTransfer();
          transfer.items.add(file);
          input.files = transfer.files;
          input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
          return 'ok:' + String(input.files?.length || 0);
        } catch (error) {
          return 'error:' + (error?.message || String(error));
        }
      })()
    `);
    if (!result.startsWith("ok:1")) throw new Error(`falha ao anexar ${fileName}: ${result.replace(/^error:/, "")}`);

    const started = Date.now();
    while (Date.now() - started < 30_000) {
      if (attachmentReady(fileName, before)) return;
      sleepSync(400);
    }
    throw new Error(`anexo não apareceu no ChatGPT: ${fileName}`);
  } finally {
    try { generationChromeEval(`delete window[${JSON.stringify(dataKey)}]; 'ok'`); } catch {}
  }
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function composerText() {
  try {
    return generationChromeEval(`
      (() => {
        const el = ${composerExpression()};
        if (!el) return '';
        if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el.value || '';
        return el.innerText || el.textContent || '';
      })()
    `);
  } catch {
    return "";
  }
}

function setComposerText(text) {
  const result = generationChromeEval(`
    (() => {
      const el = ${composerExpression()};
      if (!el) return 'no-composer';
      const value = ${JSON.stringify(text)};
      el.focus();
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        const proto = Object.getPrototypeOf(el);
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, value); else el.value = value;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        selection.removeAllRanges();
        selection.addRange(range);
        let inserted = false;
        try { inserted = document.execCommand('insertText', false, value); } catch {}
        if (!inserted) {
          el.replaceChildren(document.createTextNode(value));
          el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
        }
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return 'ok';
    })()
  `);
  if (result !== "ok") throw new Error("não foi possível preencher o prompt em segundo plano");

  const expected = normalizeText(text);
  const started = Date.now();
  while (Date.now() - started < 8_000) {
    const actual = normalizeText(composerText());
    if (actual === expected || (actual.length > 80 && expected.startsWith(actual)) || (expected.length > 80 && actual.startsWith(expected.slice(0, 80)))) return;
    sleepSync(200);
  }
  throw new Error("prompt não apareceu no composer do ChatGPT");
}

function submitComposer() {
  const started = Date.now();
  while (Date.now() - started < 20_000) {
    const result = generationChromeEval(`
      (() => {
        const composer = ${composerExpression()};
        const form = composer?.closest('form') || document;
        const buttons = [...form.querySelectorAll('button')];
        const send = form.querySelector('button[data-testid="send-button"]') || buttons.find(button => /send|enviar/i.test((button.getAttribute('aria-label') || '') + ' ' + (button.innerText || '')));
        if (!send || send.disabled || send.getAttribute('aria-disabled') === 'true') return 'waiting';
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

function confirmSubmittedTurn(text, timeoutMs = 25_000) {
  const expected = normalizeText(text);
  const expectedPrefix = expected.slice(0, 180);
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const raw = generationChromeEval(`
        (() => {
          const expected = ${JSON.stringify(expected)};
          const prefix = ${JSON.stringify(expectedPrefix)};
          const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim();
          const users = [...document.querySelectorAll('[data-message-author-role="user"]')];
          for (let i = users.length - 1; i >= 0; i -= 1) {
            const user = users[i];
            const actual = normalize(user.innerText || user.textContent || '');
            if (actual === expected || actual.includes(prefix) || expected.includes(actual)) {
              const turn = user.closest('[data-testid^="conversation-turn-"]');
              return turn?.getAttribute('data-testid') || '__confirmed_user_turn__';
            }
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
        const anchorIndex = anchor && anchor !== '__confirmed_user_turn__' ? turns.findIndex(t => t.getAttribute('data-testid') === anchor) : -1;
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
    const chrome = chromeRunning();
    return {
      ok: chrome,
      chrome,
      background: true,
      projectName: projectName(),
      projectUrl: projectUrl(),
      detail: chrome ? `Chrome disponível · Project fixo ${projectName()}` : "Google Chrome não está aberto",
    };
  } catch (error) {
    return { ok: false, chrome: false, background: true, projectName: projectName(), projectUrl: null, detail: error instanceof Error ? error.message : String(error) };
  }
}

export function probeGenerationTarget() {
  const browser = probeBrowser();
  return {
    ok: true,
    deferred: true,
    project: false,
    projectName: browser.projectName || projectName(),
    browser,
    detail: browser.chrome
      ? "Aguardando geração · ChatGPT abre somente quando um job real começar"
      : "Aguardando geração · Chrome será validado somente quando um job real começar",
  };
}

export async function generateInChatGPT({ text, files = [], destDir, timeoutMs = 320_000, onSubmitted }) {
  mkdirSync(destDir, { recursive: true });
  openFreshProjectChat();
  const baseline = snapshot();

  for (const file of files) {
    await attachFile(file);
    sleepSync(450);
  }

  setComposerText(text);
  sleepSync(300);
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
