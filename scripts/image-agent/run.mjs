#!/usr/bin/env node
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { generateInChatGPT, probeBrowser } from "./browser.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, "../..");

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]] != null) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

loadEnvFile(path.join(REPO_DIR, ".env"));
loadEnvFile(path.join(REPO_DIR, ".dev.vars"));

const BASE_URL = String(process.env.MAJUSTUDIO_BASE_URL || "https://majustudio.designpedropaulo.workers.dev").replace(/\/$/, "");
const TOKEN = String(process.env.MAJUSTUDIO_AGENT_TOKEN || "").trim();
const AGENT_ID = `mac-${os.hostname()}`;
const TMP_DIR = path.join(os.tmpdir(), "majustudio-image-agent");
const LOCK_PATH = path.join(os.tmpdir(), "majustudio-image-agent.lock");
const POLL_MS = 4000;

if (!TOKEN) throw new Error("MAJUSTUDIO_AGENT_TOKEN ausente");
if (!process.env.CHATGPT_MAJU_GENERATION_CHAT_URL) throw new Error("CHATGPT_MAJU_GENERATION_CHAT_URL ausente");

function headers(extra = {}) {
  return { Authorization: `Bearer ${TOKEN}`, ...extra };
}

async function jsonRequest(url, options = {}, label = "request") {
  const response = await fetch(`${BASE_URL}${url}`, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${label} falhou (${response.status}): ${data.error || data.message || "erro"}`);
  return data;
}

function classifyError(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/provider_refusal/i.test(message)) return { code: "provider_refusal", message };
  if (/timeout|tempo esgotado/i.test(message)) return { code: "timeout", message };
  if (/download|imagem gerada/i.test(message)) return { code: "download", message };
  if (/fetch failed|ECONN|ENOTFOUND|network|DNS/i.test(message)) return { code: "network", message };
  return { code: "agent_error", message };
}

function pidIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function acquireLock() {
  const create = () => {
    const fd = openSync(LOCK_PATH, "wx");
    try { writeFileSync(fd, String(process.pid), "utf8"); } finally { closeSync(fd); }
  };

  try {
    create();
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    let oldPid = 0;
    try { oldPid = Number(readFileSync(LOCK_PATH, "utf8").trim()); } catch {}
    if (pidIsAlive(oldPid)) throw new Error(`Outro Image Agent já está rodando (PID ${oldPid}).`);
    try { unlinkSync(LOCK_PATH); } catch {}
    create();
  }

  const cleanup = () => {
    try {
      if (existsSync(LOCK_PATH) && readFileSync(LOCK_PATH, "utf8").trim() === String(process.pid)) unlinkSync(LOCK_PATH);
    } catch {}
  };
  process.on("exit", cleanup);
  process.on("SIGINT", () => { cleanup(); process.exit(0); });
  process.on("SIGTERM", () => { cleanup(); process.exit(0); });
}

async function heartbeat(state = "idle", detail = null) {
  await jsonRequest("/api/image-generations/agent/heartbeat", {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ state, detail }),
  }, "heartbeat");
}

async function nextJob() {
  const data = await jsonRequest("/api/image-generations/agent/next", { headers: headers() }, "next job");
  return data.generation || null;
}

async function claim(id) {
  return jsonRequest(`/api/image-generations/${id}/claim`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ agentId: AGENT_ID }),
  }, "claim");
}

async function progress(id, value, stage) {
  await jsonRequest(`/api/image-generations/${id}/progress`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ progress: value, stage }),
  }, "progress");
}

async function fail(id, code, message) {
  await jsonRequest(`/api/image-generations/${id}/fail`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ code, message }),
  }, "fail");
}

async function complete(id, filePath) {
  const buffer = readFileSync(filePath);
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: "image/png" }), path.basename(filePath));
  return jsonRequest(`/api/image-generations/${id}/complete`, {
    method: "POST",
    headers: headers(),
    body: form,
  }, "complete");
}

function extensionForContentType(contentType) {
  const type = String(contentType || "").split(";", 1)[0].trim().toLowerCase();
  if (type === "image/jpeg") return ".jpg";
  if (type === "image/webp") return ".webp";
  if (type === "image/gif") return ".gif";
  if (type === "image/avif") return ".avif";
  return ".png";
}

async function downloadAsset(assetId, targetBasePath) {
  const response = await fetch(`${BASE_URL}/api/library/${assetId}/content`);
  if (!response.ok) throw new Error(`download da referência ${assetId} falhou (${response.status})`);
  const filePath = `${targetBasePath}${extensionForContentType(response.headers.get("content-type"))}`;
  writeFileSync(filePath, Buffer.from(await response.arrayBuffer()));
  return filePath;
}

function promptFromRequest(request, attachmentLabels) {
  const controls = request.controls || {};
  const dna = request.dna;
  const rules = Array.isArray(dna?.rules) ? dna.rules : [];

  return [
    "Create one photorealistic image for MAJUSTUDIO.",
    "",
    "USER DIRECTION:",
    request.prompt,
    "",
    "CONTROLS:",
    `Composition: ${controls.composition || "free"}`,
    `Clothes: ${controls.clothes || "free"}`,
    `Scene: ${controls.scene || "free"}`,
    `Identity: ${controls.identity || "free"}`,
    "",
    dna ? "IDENTITY: Use the MAJU canonical identity described below and preserve it naturally." : "IDENTITY: Free; do not force MAJU identity.",
    dna ? `Canonical traits: ${JSON.stringify(dna.traits)}` : "",
    rules.length ? `Canonical rules:\n- ${rules.join("\n- ")}` : "",
    "",
    attachmentLabels.length ? `ATTACHMENTS IN ORDER:\n${attachmentLabels.map((label, index) => `${index + 1}. ${label}`).join("\n")}` : "ATTACHMENTS: none",
    "",
    "Follow the requested composition, clothes and scene controls. Do not invent technical labels in the final image. Return only the generated image.",
  ].filter(Boolean).join("\n");
}

async function prepareReferences(job) {
  const dir = path.join(TMP_DIR, job.id);
  mkdirSync(dir, { recursive: true });
  const files = [];
  const labels = [];
  const seen = new Set();

  const add = async (assetId, label) => {
    if (!assetId || seen.has(assetId)) return;
    seen.add(assetId);
    const basePath = path.join(dir, `${String(files.length + 1).padStart(2, "0")}-${assetId}`);
    const filePath = await downloadAsset(assetId, basePath);
    files.push(filePath);
    labels.push(label);
  };

  const dna = job.request?.dna;
  if (dna?.authorityAssetIds?.face) await add(dna.authorityAssetIds.face, "MAJU face identity authority");
  const preferredBody = dna?.authorityAssetIds?.fullBody || dna?.authorityAssetIds?.halfBody;
  if (preferredBody) await add(preferredBody, "MAJU body identity authority");

  for (const reference of job.request?.references || []) {
    if (!reference?.assetId) continue;
    await add(reference.assetId, `Reference — ${reference.role}`);
  }

  return { dir, files, labels };
}

async function processJob(job) {
  console.log(`\n=== Image generation ${job.id} ===`);
  await claim(job.id);
  await heartbeat("working", JSON.stringify({ jobId: job.id, progress: 20, stage: "Agent assumiu" }));

  let live = { progress: 20, stage: "Agent assumiu" };
  const heartbeatTimer = setInterval(() => {
    void heartbeat("working", JSON.stringify({ jobId: job.id, ...live })).catch(error => console.error("heartbeat:", error.message));
  }, 5000);
  heartbeatTimer.unref?.();

  try {
    live = { progress: 30, stage: "Preparando referências" };
    await progress(job.id, live.progress, live.stage);
    const prepared = await prepareReferences(job);

    live = { progress: 40, stage: "Enviando para geração" };
    await progress(job.id, live.progress, live.stage);
    const prompt = promptFromRequest(job.request, prepared.labels);

    const resultPath = await generateInChatGPT({
      text: prompt,
      files: prepared.files,
      destDir: prepared.dir,
      onSubmitted: () => {
        live = { progress: 55, stage: "Gerando imagem" };
        void progress(job.id, live.progress, live.stage).catch(error => console.error("progress:", error.message));
      },
    });

    live = { progress: 80, stage: "Resultado recebido" };
    await progress(job.id, live.progress, live.stage);
    live = { progress: 90, stage: "Salvando resultado" };
    await progress(job.id, live.progress, live.stage);
    await complete(job.id, resultPath);
    console.log("100% · Concluído");
  } catch (error) {
    const classified = classifyError(error);
    console.error(`${classified.code}: ${classified.message}`);
    await fail(job.id, classified.code, classified.message).catch(failError => console.error("falha ao registrar erro:", failError.message));
  } finally {
    clearInterval(heartbeatTimer);
    await heartbeat("idle", null).catch(() => {});
  }
}

async function main() {
  acquireLock();
  mkdirSync(TMP_DIR, { recursive: true });
  const browser = probeBrowser();
  console.log("MAJUSTUDIO Image Agent");
  console.log(`Studio: ${BASE_URL}`);
  console.log(`Chrome: ${browser.detail}`);
  await heartbeat("idle", JSON.stringify({ browser }));

  for (;;) {
    try {
      const job = await nextJob();
      if (job) await processJob(job);
      else await heartbeat("idle", JSON.stringify({ browser: probeBrowser() }));
    } catch (error) {
      console.error("agent:", error instanceof Error ? error.message : error);
    }
    await sleep(POLL_MS);
  }
}

await main();
