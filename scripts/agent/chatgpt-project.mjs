import { copyFileSync, existsSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const DOWNLOADS_DIR = path.join(os.homedir(), "Downloads");
const MIN_IMAGE_BYTES = 40 * 1024;
const DEFAULT_GENERATION_ROOT_URL = "https://chatgpt.com/g/g-p-6ab5df7f3fc88191a9d6822a52640ad0-majustudio";
const GENERATION_MARKER_PREFIX = "majustudio-agent-generation-";

let activeGenerationTabMarker = "";
let activeGenerationWindowId = null;
let activeGenerationTabId = null;
let previousTabUrl = "";

function runAppleScript(source) {
  const result = spawnSync("osascript", ["-e", source], { encoding: "utf8" });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "osascript falhou").trim());
  return (result.stdout || "").trim();
}

function runJxa(source) {
  const result = spawnSync("osascript", ["-l", "JavaScript", "-e", source], { encoding: "utf8" });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "osascript JXA falhou").trim());
  return (result.stdout || "").trim();
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function projectName() {
  return String(process.env.CHATGPT_MAJU_PROJECT_NAME || "MAJUSTUDIO").trim() || "MAJUSTUDIO";
}

function generationRootUrl() {
  const raw = String(process.env.CHATGPT_MAJU_GENERATION_ROOT_URL || DEFAULT_GENERATION_ROOT_URL).trim() || DEFAULT_GENERATION_ROOT_URL;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL inválida");
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "chatgpt.com") {
    throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL deve apontar para https://chatgpt.com");
  }
  parsed.pathname = parsed.pathname.replace(/\/c\/[^/]+\/?$/, "").replace(/\/+$/, "");
  parsed.search = "";
  parsed.hash = "";
  if (!/^\/g\/g-p-[a-z0-9-]+$/i.test(parsed.pathname)) {
    throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL deve apontar para a raiz do Project/GPT MAJUSTUDIO");
  }
  return parsed.toString().replace(/\/$/, "");
}

function generationChatKey() {
  return new URL(generationRootUrl()).pathname;
}

function chromeRunning() {
  return runAppleScript(`tell application "System Events" to return exists process "Google Chrome"`) === "true";
}

function activeChromeTabUrl() {
  try {
    return runAppleScript(`tell application "Google Chrome" to return URL of active tab of front window`);
  } catch {
    return "";
  }
}

function rememberGenerationTabIdentity() {
  const raw = runAppleScript(`tell application "Google Chrome" to return (id of front window as text) & ":" & (id of active tab of front window as text)`);
  const [windowId, tabId] = raw.split(":").map(Number);
  if (!Number.isFinite(windowId) || !Number.isFinite(tabId)) throw new Error("não consegui identificar a aba isolada de geração");
  activeGenerationWindowId = windowId;
  activeGenerationTabId = tabId;
}

function openChromeTab(url) {
  const out = runJxa(`
    const chrome = Application("Google Chrome");
    chrome.activate();
    const win = chrome.windows[0] || chrome.Window().make();
    const tab = chrome.Tab({ url: ${JSON.stringify(url)} });
    win.tabs.push(tab);
    win.activeTabIndex = win.tabs.length;
    "ok:" + win.tabs.length;
  `);
  if (!out.startsWith("ok:")) throw new Error("não abriu aba no Chrome: " + out);
  rememberGenerationTabIdentity();
}

function activeChromeEval(js) {
  return runAppleScript(`
    tell application "Google Chrome"
      return execute active tab of front window javascript ${JSON.stringify(js)}
    end tell
  `);
}

function generationChromeEval(js) {
  if (!Number.isFinite(activeGenerationWindowId) || !Number.isFinite(activeGenerationTabId)) {
    throw new Error("aba isolada de geração ainda não foi identificada");
  }
  const out = runAppleScript(`
    tell application "Google Chrome"
      if not (exists window id ${Number(activeGenerationWindowId)}) then return "__MAJUSTUDIO_GENERATION_CHAT_NOT_FOUND__"
      tell window id ${Number(activeGenerationWindowId)}
        repeat with t in tabs
          if (id of t) is ${Number(activeGenerationTabId)} then
            return execute t javascript ${JSON.stringify(js)}
          end if
        end repeat
      end tell
      return "__MAJUSTUDIO_GENERATION_CHAT_NOT_FOUND__"
    end tell
  `);
  if (out === "__MAJUSTUDIO_GENERATION_CHAT_NOT_FOUND__") throw new Error("aba isolada de geração do ChatGPT não encontrada");
  return out;
}

function focusGenerationTab() {
  if (!Number.isFinite(activeGenerationWindowId) || !Number.isFinite(activeGenerationTabId)) {
    throw new Error("aba isolada de geração ainda não foi identificada");
  }
  const out = runAppleScript(`
    tell application "Google Chrome"
      if not (exists window id ${Number(activeGenerationWindowId)}) then return "not-found"
      tell window id ${Number(activeGenerationWindowId)}
        set tabCount to count of tabs
        repeat with i from 1 to tabCount
          set t to tab i
          if (id of t) is ${Number(activeGenerationTabId)} then
            set active tab index to i
            set index of window id ${Number(activeGenerationWindowId)} to 1
            activate
            return "ok"
          end if
        end repeat
      end tell
      return "not-found"
    end tell
  `);
  if (out !== "ok") throw new Error("não consegui focar a aba isolada de geração");
}

function focusPreviousTab() {
  if (!previousTabUrl) return false;
  try {
    return runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          set tabCount to count of tabs of w
          repeat with i from 1 to tabCount
            set t to tab i of w
            try
              if URL of t is ${JSON.stringify(previousTabUrl)} then
                set active tab index of w to i
                set index of w to 1
                activate
                return "ok"
              end if
            end try
          end repeat
        end repeat
        return "not-found"
      end tell
    `) === "ok";
  } catch {
    return false;
  }
}

function closeStaleGenerationTabs() {
  try {
    runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          repeat with i from (count of tabs of w) to 1 by -1
            set t to tab i of w
            try
              set marker to execute t javascript "window.name"
              if marker starts with ${JSON.stringify(GENERATION_MARKER_PREFIX)} then close t
            end try
          end repeat
        end repeat
      end tell
    `);
  } catch {}
}

function closeGenerationTab() {
  let closed = false;
  if (Number.isFinite(activeGenerationWindowId) && Number.isFinite(activeGenerationTabId)) {
    try {
      const out = runAppleScript(`
        tell application "Google Chrome"
          if not (exists window id ${Number(activeGenerationWindowId)}) then return "closed"
          tell window id ${Number(activeGenerationWindowId)}
            repeat with i from (count of tabs) to 1 by -1
              set t to tab i
              if (id of t) is ${Number(activeGenerationTabId)} then
                close t
                return "closed"
              end if
            end repeat
          end tell
          return "not-found"
        end tell
      `);
      closed = out === "closed";
    } catch {}
  }

  if (!closed && activeGenerationTabMarker) {
    const marker = activeGenerationTabMarker;
    try {
      closed = runAppleScript(`
        tell application "Google Chrome"
          repeat with w in windows
            repeat with i from (count of tabs of w) to 1 by -1
              set t to tab i of w
              try
                set tabMarker to execute t javascript "window.name"
                if tabMarker is ${JSON.stringify(marker)} then
                  close t
                  return "closed"
                end if
              end try
            end repeat
          end repeat
          return "not-found"
        end tell
      `) === "closed";
    } catch {}
  }

  activeGenerationTabMarker = "";
  activeGenerationWindowId = null;
  activeGenerationTabId = null;
  return closed;
}

function waitReadyActive(timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const href = activeChromeEval("location.href");
      const ready = activeChromeEval("document.readyState");
      if (href.includes("chatgpt.com") && ready === "complete") return href;
    } catch {}
    sleepSync(800);
  }
  throw new Error("ChatGPT não carregou no Chrome");
}

function composerExpression() {
  return `document.querySelector('#prompt-textarea') || document.querySelector('div.ProseMirror[contenteditable="true"]') || document.querySelector('div[contenteditable="true"][data-lexical-editor="true"]') || document.querySelector('textarea') || document.querySelector('div[contenteditable="true"]')`;
}

function focusComposer() {
  return generationChromeEval(`
    (() => {
      const el = ${composerExpression()};
      if (!el) return 'no-composer';
      el.focus();
      return 'ok';
    })()
  `);
}

function waitForComposer(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (focusComposer() === "ok") return;
    } catch {}
    sleepSync(500);
  }
  throw new Error("composer do ChatGPT não apareceu em até 30 segundos");
}

function generationSnapshot() {
  try {
    const raw = generationChromeEval(`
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
    `);
    const parsed = JSON.parse(raw);
    return {
      turnCount: Number.isFinite(parsed?.turnCount) ? parsed.turnCount : 0,
      imageKeys: Array.isArray(parsed?.imageKeys) ? parsed.imageKeys : [],
    };
  } catch {
    return { turnCount: 0, imageKeys: [] };
  }
}

function setClipboardText(text) {
  const copied = spawnSync("pbcopy", [], {
    input: text,
    encoding: "utf8",
    env: { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", LC_CTYPE: "UTF-8" },
  });
  if (copied.status !== 0) throw new Error((copied.stderr || "falha ao copiar texto para o clipboard").trim());
}

function pasteClipboard() {
  focusGenerationTab();
  runAppleScript(`
    tell application "System Events"
      tell process "Google Chrome"
        set frontmost to true
        keystroke "v" using {command down}
      end tell
    end tell
  `);
}

function pressEnter() {
  focusGenerationTab();
  runAppleScript(`
    tell application "System Events"
      tell process "Google Chrome"
        set frontmost to true
        key code 36
      end tell
    end tell
  `);
}

function composerAttachmentCount() {
  try {
    const raw = generationChromeEval(`
      (() => {
        const el = ${composerExpression()};
        const area = el ? (el.closest('form') || el.parentElement) : document.body;
        if (!area) return '0';
        return String(area.querySelectorAll('img, [data-testid*="attachment"], [class*="attachment"], [class*="thumbnail"]').length);
      })()
    `);
    const count = Number(raw);
    return Number.isFinite(count) ? count : 0;
  } catch {
    return 0;
  }
}

function attachFileViaClipboard(filePath) {
  if (!existsSync(filePath)) throw new Error(`referência não encontrada: ${filePath}`);
  focusGenerationTab();
  if (focusComposer() !== "ok") throw new Error("composer indisponível antes de anexar referência");
  const before = composerAttachmentCount();
  const escaped = filePath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  runAppleScript(`set theFile to POSIX file "${escaped}"\nset the clipboard to theFile`);
  sleepSync(350);
  pasteClipboard();
  const started = Date.now();
  while (Date.now() - started < 15_000) {
    sleepSync(500);
    if (composerAttachmentCount() > before) return;
  }
  throw new Error(`anexo não apareceu no composer: ${path.basename(filePath)}`);
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function waitForSubmittedUserTurn(text, baselineTurnCount = 0, timeoutMs = 12_000) {
  const expected = normalizeText(text);
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const raw = generationChromeEval(`
        (() => {
          const expected = ${JSON.stringify(expected)};
          const baselineTurnCount = ${Number(baselineTurnCount || 0)};
          const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim();
          const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
          for (let i = turns.length - 1; i >= 0; i -= 1) {
            const turn = turns[i];
            const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
            if (!user) continue;
            const actual = normalize(user.innerText || user.textContent || '');
            if (actual === expected || actual.includes(expected) || expected.includes(actual)) {
              return turn.getAttribute('data-testid') || '__confirmed_user_turn__';
            }
          }
          if (turns.length > baselineTurnCount) return '__confirmed_user_turn__';
          const composer = ${composerExpression()};
          const composerText = composer ? normalize(composer.innerText || composer.textContent || composer.value || '') : '';
          if (!composerText && Date.now() - ${Number(Date.now())} > 800) return '__submitted_without_turn_id__';
          return '';
        })()
      `);
      if (raw) return raw;
    } catch {}
    sleepSync(250);
  }
  throw new Error("não consegui confirmar que o envio saiu do composer do ChatGPT");
}

function currentGenerationState({ baselineTurnCount, baselineImageKeys, submittedTurnId }) {
  try {
    return JSON.parse(generationChromeEval(`
      (() => {
        const turns = [...document.querySelectorAll('[data-testid^="conversation-turn-"]')];
        const anchor = ${JSON.stringify(submittedTurnId)};
        const anchorIndex = anchor && !anchor.startsWith('__') ? turns.findIndex(t => t.getAttribute('data-testid') === anchor) : -1;
        const fresh = anchorIndex >= 0 ? turns.slice(anchorIndex + 1) : turns.slice(${Number(baselineTurnCount || 0)});
        const texts = [];
        const images = [];
        for (const turn of fresh) {
          const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
          if (user) continue;
          const assistant = turn.matches?.('[data-message-author-role="assistant"]') ? turn : turn.querySelector?.('[data-message-author-role="assistant"]');
          const root = assistant || turn;
          const text = (root.innerText || '').trim();
          if (text) texts.push(text);
          const candidates = [...root.querySelectorAll('img')].sort((a, b) => ((b.naturalWidth || b.width || 0) * (b.naturalHeight || b.height || 0)) - ((a.naturalWidth || a.width || 0) * (a.naturalHeight || a.height || 0)));
          for (const img of candidates) {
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
        const baseline = ${JSON.stringify(baselineImageKeys || [])};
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

function startAuthenticatedImageDownload(src, filename) {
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
      return '__DOWNLOAD_STARTED__';
    })()
  `);
}

function openFreshGenerationChat() {
  if (!chromeRunning()) throw new Error("Google Chrome precisa estar aberto e autenticado");
  closeStaleGenerationTabs();
  previousTabUrl = activeChromeTabUrl();
  activeGenerationTabMarker = `${GENERATION_MARKER_PREFIX}${process.pid}-${Date.now()}`;
  openChromeTab(generationRootUrl());
  const href = waitReadyActive();
  const markerResult = activeChromeEval(`window.name = ${JSON.stringify(activeGenerationTabMarker)}; window.name`);
  if (markerResult !== activeGenerationTabMarker) throw new Error("não consegui marcar a nova aba isolada de geração");
  if (!href.includes(generationChatKey())) throw new Error(`Project/GPT MAJUSTUDIO incorreto: ${href}`);
  waitForComposer();
  return href;
}

export function probeBrowser() {
  try {
    const chrome = chromeRunning();
    return {
      ok: chrome,
      chrome,
      background: true,
      projectName: projectName(),
      projectUrl: generationRootUrl(),
      detail: chrome ? `Chrome disponível · ${projectName()}` : "Google Chrome não está aberto",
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
  let submitted = false;
  try {
    openFreshGenerationChat();
    const baseline = generationSnapshot();

    for (const file of files) {
      attachFileViaClipboard(file);
      sleepSync(500);
    }

    focusGenerationTab();
    if (focusComposer() !== "ok") throw new Error("composer indisponível antes do prompt");
    setClipboardText(text);
    sleepSync(200);
    pasteClipboard();
    sleepSync(350);
    pressEnter();

    focusPreviousTab();
    submitted = true;
    onSubmitted?.();
    const submittedTurnId = waitForSubmittedUserTurn(text, baseline.turnCount || 0);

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
            closeGenerationTab();
            focusPreviousTab();
            return dest;
          }
        } catch {}
      }

      const state = currentGenerationState({
        baselineTurnCount: baseline.turnCount || 0,
        baselineImageKeys: baseline.imageKeys || [],
        submittedTurnId,
      });

      if (state.newImage?.src && state.newImage.key && state.newImage.key !== detectedKey) {
        detectedKey = state.newImage.key;
        const filename = `majustudio-agent-${Date.now()}.png`;
        downloadPath = path.join(DOWNLOADS_DIR, filename);
        if (startAuthenticatedImageDownload(state.newImage.src, filename) !== "__DOWNLOAD_STARTED__") {
          throw new Error("falha ao iniciar download da imagem");
        }
      } else if (state.freshTurnCount > 0 && isRefusal(state.assistantText)) {
        throw new Error(`provider_refusal: ${String(state.assistantText).replace(/\s+/g, " ").slice(0, 500)}`);
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    throw new Error("timeout: tempo esgotado esperando a imagem gerada");
  } finally {
    if (!submitted) focusPreviousTab();
    closeGenerationTab();
    focusPreviousTab();
  }
}
