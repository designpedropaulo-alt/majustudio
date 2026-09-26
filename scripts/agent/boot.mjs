#!/usr/bin/env node
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { accessHeaders } from "./access-client.mjs";
import { closeOwnedGenerationTabs } from "./browser-session-cleanup.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, "../..");
const IMAGE_AGENT_PATH = path.join(SCRIPT_DIR, "image-agent.mjs");
const IMAGE_AGENT_LOCK_PATH = path.join(os.tmpdir(), "majustudio-image-agent.lock");
const POLL_MS = 3000;
const MAX_POLL_BACKOFF_MS = 30_000;
const RESTART_BACKOFF_MS = 4000;
const PROJECT_NAME = "MAJUSTUDIO";
const PROJECT_URL = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";

function loadEnv(filePath) {
  if (!existsSync(filePath)) return;
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]] != null) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

loadEnv(path.join(REPO_DIR, ".env"));
loadEnv(path.join(REPO_DIR, ".dev.vars"));

const BASE_URL = String(process.env.MAJUSTUDIO_BASE_URL || "https://majustudio.designpedropaulo.workers.dev").replace(/\/$/, "");
const TOKEN = String(process.env.MAJUSTUDIO_AGENT_TOKEN || "").trim();
if (!TOKEN) throw new Error("MAJUSTUDIO_AGENT_TOKEN ausente");
if (!existsSync(IMAGE_AGENT_PATH)) throw new Error(`Image Agent ausente: ${IMAGE_AGENT_PATH}`);

let child = null;
let desiredState = "paused";
let stopping = false;
let lastError = null;
let nextRestartAt = 0;

function auth(extra = {}) {
  return accessHeaders({ Authorization: `Bearer ${TOKEN}`, ...extra });
}

async function api(pathname, init = {}, label = "request") {
  const response = await fetch(`${BASE_URL}${pathname}`, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${label} falhou (${response.status}): ${data.error || data.message || "erro"}`);
  return data;
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readLockedAgentPid() {
  if (!existsSync(IMAGE_AGENT_LOCK_PATH)) return 0;
  try {
    const pid = Number(readFileSync(IMAGE_AGENT_LOCK_PATH, "utf8").trim());
    return Number.isInteger(pid) && pid > 0 ? pid : 0;
  } catch {
    return 0;
  }
}

function removeStaleAgentLock(expectedPid = null) {
  try {
    if (!existsSync(IMAGE_AGENT_LOCK_PATH)) return;
    if (expectedPid != null) {
      const current = readLockedAgentPid();
      if (current && current !== expectedPid) return;
    }
    unlinkSync(IMAGE_AGENT_LOCK_PATH);
  } catch {}
}

async function reclaimOrphanAgent() {
  const pid = readLockedAgentPid();
  if (!pid) {
    removeStaleAgentLock();
    return;
  }
  if (!processAlive(pid)) {
    removeStaleAgentLock(pid);
    return;
  }

  console.log(`Image Agent órfão detectado · PID ${pid} · encerrando antes de iniciar nova sessão`);
  closeOwnedGenerationTabs();
  try { process.kill(pid, "SIGTERM"); } catch {}
  const deadline = Date.now() + 5000;
  while (processAlive(pid) && Date.now() < deadline) await sleep(150);

  if (processAlive(pid)) {
    throw new Error(`Image Agent órfão PID ${pid} não encerrou após SIGTERM; novo Agent não será iniciado`);
  }
  removeStaleAgentLock(pid);
  console.log(`Image Agent órfão encerrado · PID ${pid}`);
}

function childAlive() {
  return !!child && child.exitCode == null && !child.killed;
}

function detail() {
  return JSON.stringify({
    host: os.hostname(),
    projectName: PROJECT_NAME,
    agentPid: childAlive() ? child.pid : null,
    desiredState,
    lastError,
  });
}

async function bootHeartbeat(state) {
  await api("/api/agent-control/boot-heartbeat", {
    method: "POST",
    headers: auth({ "Content-Type": "application/json" }),
    body: JSON.stringify({ state, detail: detail() }),
  }, "boot heartbeat");
}

async function readControl() {
  return api("/api/agent-control/next", { headers: auth() }, "agent control");
}

async function ack(commandSeq) {
  return api("/api/agent-control/ack", {
    method: "POST",
    headers: auth({ "Content-Type": "application/json" }),
    body: JSON.stringify({ commandSeq }),
  }, "agent control ack");
}

function startAgent() {
  if (childAlive()) return;
  if (Date.now() < nextRestartAt) return;

  const lockedPid = readLockedAgentPid();
  if (lockedPid && processAlive(lockedPid)) {
    lastError = `Image Agent externo ainda ativo (PID ${lockedPid})`;
    nextRestartAt = Date.now() + RESTART_BACKOFF_MS;
    return;
  }
  if (lockedPid && !processAlive(lockedPid)) removeStaleAgentLock(lockedPid);

  lastError = null;
  child = spawn(process.execPath, [IMAGE_AGENT_PATH], {
    cwd: REPO_DIR,
    env: {
      ...process.env,
      CHATGPT_MAJU_PROJECT_NAME: PROJECT_NAME,
      CHATGPT_MAJU_GENERATION_ROOT_URL: PROJECT_URL,
    },
    stdio: "inherit",
  });

  console.log(`MAJU Image Agent iniciado · PID ${child.pid}`);
  child.once("exit", (code, signal) => {
    const wasStopping = stopping;
    const description = `Image Agent encerrou (code=${code ?? "null"}, signal=${signal ?? "null"})`;
    child = null;
    if (!wasStopping && desiredState === "active") {
      lastError = description;
      nextRestartAt = Date.now() + RESTART_BACKOFF_MS;
      console.error(`${description} · nova tentativa automática em ${RESTART_BACKOFF_MS / 1000}s`);
    }
  });
}

async function stopAgent() {
  if (!childAlive()) {
    child = null;
    closeOwnedGenerationTabs();
    return;
  }
  stopping = true;
  const target = child;
  closeOwnedGenerationTabs();
  target.kill("SIGTERM");
  const deadline = Date.now() + 5000;
  while (target.exitCode == null && Date.now() < deadline) await sleep(150);
  if (target.exitCode == null) target.kill("SIGKILL");
  stopping = false;
  if (child === target) child = null;
}

async function restartAgent() {
  await stopAgent();
  await reclaimOrphanAgent();
  nextRestartAt = 0;
  startAgent();
}

async function reconcile(control) {
  desiredState = control.desiredState === "active" ? "active" : "paused";
  const hasPendingCommand = Number(control.commandSeq) > Number(control.ackSeq);

  if (hasPendingCommand && control.command === "restart") {
    desiredState = "active";
    await restartAgent();
    await ack(control.commandSeq);
    return;
  }

  if (desiredState === "paused") await stopAgent();
  else startAgent();

  if (hasPendingCommand) await ack(control.commandSeq);
}

async function shutdown() {
  desiredState = "paused";
  await stopAgent().catch(() => {});
  await bootHeartbeat("offline").catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

async function main() {
  console.log("MAJUSTUDIO Boot V1");
  console.log(`Studio: ${BASE_URL}`);
  console.log(`Project: ${PROJECT_NAME}`);
  console.log("Boot iniciado. O estado Ativo/Pausado vem do Studio.");

  closeOwnedGenerationTabs();
  await sleep(400);
  await reclaimOrphanAgent();
  let pollDelay = POLL_MS;
  let lastLoggedError = "";

  for (;;) {
    try {
      const control = await readControl();
      await reconcile(control);
      const state = desiredState === "paused" ? "paused" : childAlive() ? "active" : lastError ? "recovering" : "starting";
      await bootHeartbeat(state);
      pollDelay = POLL_MS;
      lastLoggedError = "";
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (lastError !== lastLoggedError) console.error("boot:", lastError);
      lastLoggedError = lastError;
      pollDelay = Math.min(MAX_POLL_BACKOFF_MS, Math.max(POLL_MS, pollDelay * 2));
      await bootHeartbeat("error").catch(() => {});
    }
    await sleep(pollDelay);
  }
}

await main();