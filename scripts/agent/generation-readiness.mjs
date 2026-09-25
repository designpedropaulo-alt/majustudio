import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT_URL = "https://chatgpt.com/";
const STATE_DIR = path.join(os.homedir(), ".majustudio");
const PROJECT_CACHE_PATH = path.join(STATE_DIR, "chatgpt-project.json");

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

function cachedProjectUrl() {
  try {
    if (!existsSync(PROJECT_CACHE_PATH)) return null;
    const parsed = JSON.parse(readFileSync(PROJECT_CACHE_PATH, "utf8"));
    if (parsed?.name === projectName() && typeof parsed?.url === "string" && parsed.url.startsWith(ROOT_URL)) return parsed.url;
  } catch {}
  return null;
}

function writeProjectCache(url) {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(PROJECT_CACHE_PATH, JSON.stringify({ name: projectName(), url, updatedAt: new Date().toISOString() }, null, 2));
}

function waitReady(windowId, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const raw = runAppleScript(`tell application "Google Chrome" to tell active tab of window id ${Number(windowId)} to return (URL as text) & "|" & (execute javascript "document.readyState")`);
      const [url, ready] = raw.split("|");
      if (url?.includes("chatgpt.com") && ready === "complete") return;
    } catch {}
    sleepSync(600);
  }
  throw new Error("ChatGPT não carregou para o preflight do Agent");
}

function evalIn(windowId, js) {
  return runAppleScript(`tell application "Google Chrome" to tell active tab of window id ${Number(windowId)} to return execute javascript ${JSON.stringify(js)}`);
}

function navigate(windowId, url) {
  runAppleScript(`tell application "Google Chrome" to tell active tab of window id ${Number(windowId)} to set URL to ${JSON.stringify(url)}`);
  sleepSync(500);
  waitReady(windowId);
}

function projectPageValid(windowId) {
  return evalIn(windowId, `
    (() => {
      const wanted = ${JSON.stringify(normalize(projectName()))};
      const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
      const body = normalize(document.body?.innerText || '');
      const composer = Boolean(document.querySelector('#prompt-textarea') || document.querySelector("div[contenteditable='true']") || document.querySelector('textarea'));
      return String(composer && body.includes(wanted));
    })()
  `) === "true";
}

function discoverProjectUrl(windowId) {
  const name = normalize(projectName());
  const search = () => evalIn(windowId, `
    (() => {
      const target = ${JSON.stringify(name)};
      const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
      const anchors = [...document.querySelectorAll('a[href]')];
      const found = anchors.filter(anchor => {
        const label = normalize((anchor.innerText || '') + ' ' + (anchor.getAttribute('aria-label') || '') + ' ' + (anchor.getAttribute('title') || ''));
        return label === target && String(anchor.href || '').startsWith('https://chatgpt.com/');
      });
      const preferred = found.find(anchor => /project|\\/g\\//i.test(anchor.href || '')) || found[0];
      return preferred?.href || '';
    })()
  `);

  let url = search();
  if (url) return url;
  try {
    evalIn(windowId, `
      (() => {
        const controls = [...document.querySelectorAll('button, [role="button"]')];
        const trigger = controls.find(el => /projects|projetos/i.test((el.getAttribute('aria-label') || '') + ' ' + (el.innerText || '')));
        if (trigger) trigger.click();
        return 'ok';
      })()
    `);
  } catch {}
  sleepSync(700);
  return search();
}

export function probeGenerationTarget() {
  let windowId = null;
  try {
    const chrome = runAppleScript(`tell application "System Events" to return exists process "Google Chrome"`) === "true";
    if (!chrome) return { ok: false, project: false, projectName: projectName(), detail: "Google Chrome não está aberto" };

    const raw = runAppleScript(`
      tell application "Google Chrome"
        if not (exists window 1) then error "Google Chrome precisa estar aberto e autenticado"
        set w to make new window
        set URL of active tab of w to ${JSON.stringify(ROOT_URL)}
        set minimized of w to true
        return id of w
      end tell
    `);
    windowId = Number(raw);
    if (!Number.isFinite(windowId)) throw new Error("não foi possível abrir o preflight do ChatGPT");
    waitReady(windowId);

    const cached = cachedProjectUrl();
    if (cached) {
      navigate(windowId, cached);
      if (projectPageValid(windowId)) {
        return { ok: true, project: true, projectName: projectName(), detail: `Project ${projectName()} validado` };
      }
      navigate(windowId, ROOT_URL);
    }

    const url = discoverProjectUrl(windowId);
    if (!url) return { ok: false, project: false, projectName: projectName(), detail: `Projeto ChatGPT não encontrado: ${projectName()}` };
    navigate(windowId, url);
    if (!projectPageValid(windowId)) return { ok: false, project: false, projectName: projectName(), detail: `Projeto ChatGPT inválido ou sem composer: ${projectName()}` };
    writeProjectCache(url);
    return { ok: true, project: true, projectName: projectName(), detail: `Project ${projectName()} validado` };
  } catch (error) {
    return { ok: false, project: false, projectName: projectName(), detail: error instanceof Error ? error.message : String(error) };
  } finally {
    if (Number.isFinite(windowId)) {
      try { runAppleScript(`tell application "Google Chrome" to close window id ${Number(windowId)}`); } catch {}
    }
  }
}
