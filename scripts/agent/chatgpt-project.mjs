import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const DOWNLOADS_DIR = path.join(os.homedir(), "Downloads");
const MIN_IMAGE_BYTES = 40 * 1024;
const DEFAULT_GENERATION_ROOT_URL = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";
const GENERATION_MARKER_PREFIX = "majustudio-agent-generation-";

let activeGenerationTabMarker = "";
let previousTabLocation = null;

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
  parsed.search = "";
  parsed.hash = "";
  if (!/^\/g\/g-p-[a-z0-9]+\/project\/?$/i.test(parsed.pathname)) {
    throw new Error("CHATGPT_MAJU_GENERATION_ROOT_URL deve apontar para o link direto /project do MAJUSTUDIO");
  }
  parsed.pathname = parsed.pathname.replace(/\/$/, "");
  return parsed.toString().replace(/\/$/, "");
}

function generationChatKey() {
  return new URL(generationRootUrl()).pathname.replace(/\/project$/, "");
}

function chromeRunning() {
  return runAppleScript(`tell application "System Events" to return exists process "Google Chrome"`) === "true";
}

function activeChromeTabLocation() {
  try {
    const raw = runAppleScript(`
      tell application "Google Chrome"
        if (count of windows) is 0 then return ""
        return ((index of front window) as text) & "|||" & ((active tab index of front window) as text) & "|||" & (URL of active tab of front window)
      end tell
    `);
    const parts = raw.split("|||");
    if (parts.length < 3) return null;
    const windowIndex = Number(parts[0]);
    const tabIndex = Number(parts[1]);
    const url = parts.slice(2).join("|||");
    if (!Number.isInteger(windowIndex) || windowIndex < 1 || !Number.isInteger(tabIndex) || tabIndex < 1 || !url) return null;
    return { windowIndex, tabIndex, url };
  } catch {
    return null;
  }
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
}

function activeChromeEval(js) {
  return runAppleScript(`
    tell application "Google Chrome"
      return execute active tab of front window javascript ${JSON.stringify(js)}
    end tell
  `);
}

function generationChromeEval(js) {
  if (!activeGenerationTabMarker) throw new Error("aba isolada de geração ainda não foi marcada");
  const key = generationChatKey();
  const marker = activeGenerationTabMarker;
  const out = runAppleScript(`
    tell application "Google Chrome"
      repeat with w in windows
        repeat with t in tabs of w
          try
            set u to URL of t
            if u contains ${JSON.stringify(key)} then
              set tabMarker to execute t javascript "window.name"
              if tabMarker is ${JSON.stringify(marker)} then
                return execute t javascript ${JSON.stringify(js)}
              end if
            end if
          end try
        end repeat
      end repeat
      return "__MAJUSTUDIO_GENERATION_CHAT_NOT_FOUND__"
    end tell
  `);
  if (out === "__MAJUSTUDIO_GENERATION_CHAT_NOT_FOUND__") throw new Error("aba isolada de geração do ChatGPT não encontrada");
  return out;
}

function focusGenerationTab() {
  if (!activeGenerationTabMarker) throw new Error("aba isolada de geração ainda não foi marcada");
  const key = generationChatKey();
  const marker = activeGenerationTabMarker;
  const out = runAppleScript(`
    tell application "Google Chrome"
      repeat with w in windows
        set tabCount to count of tabs of w
        repeat with i from 1 to tabCount
          set t to tab i of w
          try
            set u to URL of t
            if u contains ${JSON.stringify(key)} then
              set tabMarker to execute t javascript "window.name"
              if tabMarker is ${JSON.stringify(marker)} then
                set active tab index of w to i
                set index of w to 1
                activate
                return "ok"
              end if
            end if
          end try
        end repeat
      end repeat
      return "not-found"
    end tell
  `);
  if (out !== "ok") throw new Error("não consegui focar a aba isolada de geração");
}

function focusPreviousTab() {
  const previous = previousTabLocation;
  if (!previous?.url) return false;
  try {
    const direct = runAppleScript(`
      tell application "Google Chrome"
        try
          if (count of windows) >= ${previous.windowIndex} then
            set w to window ${previous.windowIndex}
            if (count of tabs of w) >= ${previous.tabIndex} then
              set t to tab ${previous.tabIndex} of w
              if URL of t is ${JSON.stringify(previous.url)} then
                set active tab index of w to ${previous.tabIndex}
                set index of w to 1
                activate
                return "ok"
              end if
            end if
          end if
        end try
        return "not-found"
      end tell
    `);
    if (direct === "ok") return true;

    return runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          set tabCount to count of tabs of w
          repeat with i from 1 to tabCount
            set t to tab i of w
            try
              if URL of t is ${JSON.stringify(previous.url)} then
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
  const key = generationChatKey();
  try {
    runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          repeat with i from (count of tabs of w) to 1 by -1
            set t to tab i of w
            try
              set u to URL of t
              if u contains ${JSON.stringify(key)} then
                set marker to execute t javascript "window.name"
                if marker starts with ${JSON.stringify(GENERATION_MARKER_PREFIX)} then close t
              end if
            end try
          end repeat
        end repeat
      end tell
    `);
  } catch {}
}

function closeGenerationTab() {
  if (!activeGenerationTabMarker) return;
  const key = generationChatKey();
  const marker = activeGenerationTabMarker;
  try {
    runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          repeat with i from (count of tabs of w) to 1 by -1
            set t to tab i of w
            try
              set u to URL of t
              if u contains ${JSON.stringify(key)} then
                set tabMarker to execute t javascript "window.name"
                if tabMarker is ${JSON.stringify(marker)} then
                  close t
                  return "closed"
                end if
              end if
            end try
          end repeat
        end repeat
        return "not-found"
      end tell
    `);
  } catch {}
  activeGenerationTabMarker = "";
}

function waitReadyActiveGeneration(timeoutMs = 60_000) {
  const started = Date.now();
  const key = generationChatKey();
  while (Date.now() - started < timeoutMs) {
    try {
      const href = activeChromeEval("location.href");
      const ready = activeChromeEval("document.readyState");
      if (href.includes(key) && ready === "complete") return href;
    } catch {}
    sleepSync(800);
  }
  throw new Error("Project MAJUSTUDIO não carregou na nova aba do Chrome");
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
        const seen = new Set();
        const composer = ${composerExpression()};
        const composerArea = composer ? (composer.closest('form') || composer.parentElement) : null;
        const addImage = img => {
          if (composerArea?.contains(img)) return;
          if (img.closest('[data-message-author-role="user"]')) return;
          const turn = img.closest('[data-testid^="conversation-turn-"]');
          if (turn) {
            const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
            if (user) return;
          }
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
          if (!imageKeys.includes(key)) imageKeys.push(key);
        };
        for (const img of document.querySelectorAll('main img, [role="main"] img, article img, img')) addImage(img);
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

function waitForSubmittedUserTurn(text, baselineTurnCount = 0, timeoutMs = 6_000) {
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
          if (location.pathname.includes('/c/')) return '__confirmed_by_conversation_url__';
          if (turns.length > baselineTurnCount) return '__confirmed_by_turn_count__';
          return '';
        })()
      `);
      if (raw) return raw;
    } catch {}
    sleepSync(250);
  }
  return "__submitted_unconfirmed__";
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
        const seenSrc = new Set();
        const seenKeys = new Set();
        const addImage = img => {
          const src = img.currentSrc || img.src || '';
          if (!src || seenSrc.has(src)) return;
          const naturalWidth = img.naturalWidth || img.width || 0;
          const naturalHeight = img.naturalHeight || img.height || 0;
          const rect = img.getBoundingClientRect?.() || { width: 0, height: 0 };
          const alt = img.alt || '';
          const generatedAlt = /^(Imagem gerada:|Generated image)/i.test(alt);
          const renderedLarge = rect.width >= 280 && rect.height >= 280 && rect.width * rect.height >= 100000;
          const naturalLarge = naturalWidth >= 512 && naturalHeight >= 512 && naturalWidth * naturalHeight >= 250000;
          if (!generatedAlt && !(renderedLarge && naturalLarge)) return;
          let key = src;
          try { const u = new URL(src, location.href); key = u.searchParams.get('id') || src; } catch {}
          seenSrc.add(src);
          if (seenKeys.has(key)) return;
          seenKeys.add(key);
          images.push({ src, key, area: Math.max(rect.width * rect.height, naturalWidth * naturalHeight), generatedAlt });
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
        const candidates = [...document.querySelectorAll('main img, [role="main"] img, article img, img')];
        for (const img of candidates) {
          if (composerArea?.contains(img)) continue;
          if (img.closest('[data-message-author-role="user"]')) continue;
          const turn = img.closest('[data-testid^="conversation-turn-"]');
          if (turn) {
            const user = turn.matches?.('[data-message-author-role="user"]') ? turn : turn.querySelector?.('[data-message-author-role="user"]');
            if (user) continue;
          }
          addImage(img);
        }

        const baseline = ${JSON.stringify(baselineImageKeys || [])};
        const newImages = images.filter(img => !baseline.includes(img.key));
        const main = document.querySelector('main, [role="main"]');
        const pageText = (main?.innerText || '').trim();
        return JSON.stringify({ freshTurnCount: fresh.length, assistantText: texts.join('\\n'), pageText, newImages });
      })()
    `));
  } catch {
    return { freshTurnCount: 0, assistantText: "", pageText: "", newImages: [] };
  }
}

function isRefusal(text) {
  return /(?:não\s+(?:posso|consigo)|nao\s+(?:posso|consigo)|não foi possível|nao foi possivel|falha ao gerar|sistema de segurança|safety|policy|bloquead[oa]s?|não posso ajudar|nao posso ajudar)/i.test(String(text || ""));
}

function isProviderFailurePage(text) {
  return /(?:tentativas?\s+(?:foram\s+)?bloquead[oa]s?|não foi possível gerar|nao foi possivel gerar|falha(?:ram)?\s+(?:ao|na)\s+gera(?:r|ção)|image generation failed|generation failed|blocked by (?:the )?system)/i.test(String(text || ""));
}

function startAuthenticatedImageDownload(src, filename) {
  return generationChromeEval(`
    (() => {
      window.__majustudioDownloads = window.__majustudioDownloads || {};
      const registry = window.__majustudioDownloads;
      registry[${JSON.stringify(filename)}] = { status: 'pending', mimeType: '', error: '' };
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
          registry[${JSON.stringify(filename)}] = { status: 'success', mimeType: blob.type || '', error: '' };
          setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
        })
        .catch(error => {
          registry[${JSON.stringify(filename)}] = { status: 'error', mimeType: '', error: String(error?.message || error || 'download failed') };
        });
      return '__DOWNLOAD_STARTED__';
    })()
  `);
}

function authenticatedDownloadState(filename) {
  try {
    const raw = generationChromeEval(`JSON.stringify((window.__majustudioDownloads || {})[${JSON.stringify(filename)}] || { status: 'idle', mimeType: '', error: '' })`);
    return JSON.parse(raw);
  } catch {
    return { status: "unknown", mimeType: "", error: "" };
  }
}

function detectDownloadedImageType(filePath) {
  const bytes = readFileSync(filePath);
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { extension: ".png", mimeType: "image/png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { extension: ".jpg", mimeType: "image/jpeg" };
  }
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") {
    return { extension: ".webp", mimeType: "image/webp" };
  }
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = bytes.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis") return { extension: ".avif", mimeType: "image/avif" };
  }
  throw new Error("download: formato da imagem gerada não reconhecido");
}

function openFreshGenerationChat() {
  if (!chromeRunning()) throw new Error("Google Chrome precisa estar aberto e autenticado");
  closeStaleGenerationTabs();
  previousTabLocation = activeChromeTabLocation();
  activeGenerationTabMarker = `${GENERATION_MARKER_PREFIX}${process.pid}-${Date.now()}`;
  openChromeTab(generationRootUrl());
  const href = waitReadyActiveGeneration();
  if (!href.includes(generationChatKey())) throw new Error(`Project MAJUSTUDIO incorreto: ${href}`);
  const markerResult = activeChromeEval(`window.name = ${JSON.stringify(activeGenerationTabMarker)}; window.name`);
  if (markerResult !== activeGenerationTabMarker) throw new Error("não consegui marcar a nova aba isolada de geração");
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

async function generateImagesInChatGPT({ text, files = [], destDir, expectedCount = 1, timeoutMs = 320_000, onSubmitted, onImageDetected, onDownloadStarted }) {
  const wanted = Math.max(1, Math.round(Number(expectedCount) || 1));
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

    submitted = true;
    onSubmitted?.();
    sleepSync(400);
    focusPreviousTab();
    const submittedTurnId = waitForSubmittedUserTurn(text, baseline.turnCount || 0);

    const started = Date.now();
    const downloads = new Map();
    const completed = [];
    let discoveryOrder = 0;

    while (Date.now() - started < timeoutMs) {
      for (const [key, download] of [...downloads.entries()]) {
        const downloadState = authenticatedDownloadState(download.filename);
        if (downloadState.status === "error") throw new Error(`download: ${downloadState.error || "falha no download autenticado"}`);
        if (downloadState.status !== "success" || !existsSync(download.path)) continue;
        try {
          if (statSync(download.path).size < MIN_IMAGE_BYTES) continue;
          const imageType = detectDownloadedImageType(download.path);
          const dest = path.join(destDir, `maju-${String(download.order + 1).padStart(2, "0")}-${Date.now()}${imageType.extension}`);
          copyFileSync(download.path, dest);
          try { unlinkSync(download.path); } catch {}
          completed.push({ key, order: download.order, path: dest });
          downloads.delete(key);
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("download:")) throw error;
        }
      }

      if (completed.length >= wanted) {
        const ordered = completed.sort((a, b) => a.order - b.order).slice(0, wanted).map((entry) => entry.path);
        closeGenerationTab();
        focusPreviousTab();
        return ordered;
      }

      const state = currentGenerationState({
        baselineTurnCount: baseline.turnCount || 0,
        baselineImageKeys: baseline.imageKeys || [],
        submittedTurnId,
      });

      for (const image of state.newImages || []) {
        if (!image?.src || !image?.key) continue;
        if (downloads.has(image.key) || completed.some((entry) => entry.key === image.key)) continue;
        if (downloads.size + completed.length >= wanted) break;
        const order = discoveryOrder++;
        onImageDetected?.(Math.min(wanted, order + 1), wanted);
        const filename = `majustudio-agent-${Date.now()}-${order + 1}.bin`;
        const downloadPath = path.join(DOWNLOADS_DIR, filename);
        if (startAuthenticatedImageDownload(image.src, filename) !== "__DOWNLOAD_STARTED__") {
          throw new Error("download: falha ao iniciar download da imagem");
        }
        downloads.set(image.key, { filename, path: downloadPath, order });
        onDownloadStarted?.(Math.min(wanted, order + 1), wanted);
      }

      if (state.freshTurnCount > 0 && isRefusal(state.assistantText)) {
        throw new Error(`provider_refusal: ${String(state.assistantText).replace(/\s+/g, " ").slice(0, 500)}`);
      }
      if (isProviderFailurePage(state.pageText)) {
        throw new Error(`provider_generation_failed: ${String(state.pageText).replace(/\s+/g, " ").slice(-500)}`);
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    throw new Error(`timeout: tempo esgotado esperando ${wanted} imagem(ns) gerada(s); recebidas ${completed.length}`);
  } finally {
    if (!submitted) focusPreviousTab();
    closeGenerationTab();
    focusPreviousTab();
  }
}

export async function generateInChatGPT(options) {
  const results = await generateImagesInChatGPT({ ...options, expectedCount: 1 });
  return results[0];
}

export async function generateBatchInChatGPT({ expectedCount, ...options }) {
  const wanted = Math.max(1, Math.round(Number(expectedCount) || 1));
  const timeoutMs = options.timeoutMs ?? Math.min(15 * 60_000, Math.max(320_000, wanted * 90_000));
  return generateImagesInChatGPT({ ...options, expectedCount: wanted, timeoutMs });
}
