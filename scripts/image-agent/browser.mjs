import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const DOWNLOADS_DIR = path.join(os.homedir(), "Downloads");
const MIN_IMAGE_BYTES = 40 * 1024;
let activeTabMarker = "";

function runJavaScriptForAutomation(source) {
  const result = spawnSync("osascript", ["-l", "JavaScript", "-e", source], { encoding: "utf8" });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "osascript falhou").trim());
  return (result.stdout || "").trim();
}

function runAppleScript(source) {
  const result = spawnSync("osascript", ["-e", source], { encoding: "utf8" });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "osascript falhou").trim());
  return (result.stdout || "").trim();
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function generationRootUrl() {
  const raw = String(process.env.CHATGPT_MAJU_GENERATION_CHAT_URL || "").trim();
  if (!raw) throw new Error("CHATGPT_MAJU_GENERATION_CHAT_URL ausente");
  const url = new URL(raw);
  if (url.hostname !== "chatgpt.com") throw new Error("CHATGPT_MAJU_GENERATION_CHAT_URL precisa apontar para chatgpt.com");
  url.pathname = url.pathname.replace(/\/c\/[^/]+\/?$/, "");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

function openChromeTab(url) {
  const output = runJavaScriptForAutomation(`
    const chrome = Application("Google Chrome");
    chrome.activate();
    const win = chrome.windows[0] || chrome.Window().make();
    const tab = chrome.Tab({ url: ${JSON.stringify(url)} });
    win.tabs.push(tab);
    win.activeTabIndex = win.tabs.length;
    "ok";
  `);
  if (output !== "ok") throw new Error("não foi possível abrir uma nova aba no Chrome");
}

function activeChromeEval(js) {
  return runAppleScript(`
    tell application "Google Chrome"
      tell active tab of front window
        execute javascript ${JSON.stringify(js)}
      end tell
    end tell
  `);
}

function generationChromeEval(js) {
  if (!activeTabMarker) throw new Error("aba de geração ainda não foi marcada");
  const marker = activeTabMarker;
  const output = runAppleScript(`
    tell application "Google Chrome"
      repeat with w in windows
        repeat with t in tabs of w
          try
            tell t
              set currentMarker to execute javascript "window.name"
              if currentMarker is ${JSON.stringify(marker)} then
                return execute javascript ${JSON.stringify(js)}
              end if
            end tell
          end try
        end repeat
      end repeat
    end tell
    return "__NOT_FOUND__"
  `);
  if (output === "__NOT_FOUND__") throw new Error("aba isolada de geração não encontrada");
  return output;
}

function waitReady(timeoutMs = 60_000) {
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

function copyText(text) {
  const result = spawnSync("pbcopy", [], {
    input: text,
    encoding: "utf8",
    env: { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", LC_CTYPE: "UTF-8" },
  });
  if (result.status !== 0) throw new Error("falha ao copiar prompt para o clipboard");
}

function paste() {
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
  runAppleScript(`
    tell application "System Events"
      tell process "Google Chrome"
        set frontmost to true
        key code 36
      end tell
    end tell
  `);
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

function attachFile(filePath) {
  if (!existsSync(filePath)) throw new Error(`referência não encontrada: ${filePath}`);
  if (focusComposer() !== "ok") throw new Error("composer indisponível para anexar referência");
  const before = attachmentCount();
  const escaped = filePath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  runAppleScript(`set the clipboard to POSIX file "${escaped}"`);
  sleepSync(300);
  paste();
  const started = Date.now();
  while (Date.now() - started < 15_000) {
    sleepSync(500);
    if (attachmentCount() > before) return;
  }
  throw new Error(`anexo não apareceu no ChatGPT: ${path.basename(filePath)}`);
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
            const id = turn.getAttribute('data-testid') || '';
            if (id) return id;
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
            images.push({ src, key, alt: img.alt || '', width, height });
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
    return { ok: chrome, chrome, detail: chrome ? "Chrome disponível" : "Google Chrome não está aberto" };
  } catch (error) {
    return { ok: false, chrome: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export async function generateInChatGPT({ text, files = [], destDir, timeoutMs = 320_000, onSubmitted }) {
  mkdirSync(destDir, { recursive: true });
  const url = generationRootUrl();
  activeTabMarker = `majustudio-image-${process.pid}-${Date.now()}`;
  openChromeTab(url);
  const href = waitReady();
  const marker = activeChromeEval(`window.name = ${JSON.stringify(activeTabMarker)}; window.name`);
  if (marker !== activeTabMarker) throw new Error("não consegui isolar a aba de geração");
  if (!href.includes("chatgpt.com")) throw new Error(`URL inesperada do ChatGPT: ${href}`);
  waitForComposer();
  const baseline = snapshot();

  for (const file of files) {
    attachFile(file);
    sleepSync(450);
  }

  copyText(text);
  sleepSync(150);
  paste();
  sleepSync(300);
  pressEnter();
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

    const state = currentState({
      baselineTurnCount: baseline.turnCount || 0,
      baselineImageKeys: baseline.imageKeys || [],
      submittedTurnId,
    });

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
