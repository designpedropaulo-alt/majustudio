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

function headers(extra = {}) { return { Authorization: `Bearer ${TOKEN}`, ...extra }; }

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

function pidIsAlive(pid) { try { if (!Number.isInteger(pid) || pid <= 0) return false; process.kill(pid, 0); return true; } catch { return false; } }
function acquireLock() {
  const create = () => { const fd = openSync(LOCK_PATH, "wx"); try { writeFileSync(fd, String(process.pid), "utf8"); } finally { closeSync(fd); } };
  try { create(); } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    let oldPid = 0; try { oldPid = Number(readFileSync(LOCK_PATH, "utf8").trim()); } catch {}
    if (pidIsAlive(oldPid)) throw new Error(`Outro Image Agent já está rodando (PID ${oldPid}).`);
    try { unlinkSync(LOCK_PATH); } catch {}
    create();
  }
  const cleanup = () => { try { if (existsSync(LOCK_PATH) && readFileSync(LOCK_PATH, "utf8").trim() === String(process.pid)) unlinkSync(LOCK_PATH); } catch {} };
  process.on("exit", cleanup); process.on("SIGINT", () => { cleanup(); process.exit(0); }); process.on("SIGTERM", () => { cleanup(); process.exit(0); });
}

async function heartbeat(state = "idle", detail = null) {
  await jsonRequest("/api/generation-agent/heartbeat", { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ state, detail }) }, "heartbeat");
}
async function nextItem() { const data = await jsonRequest("/api/generation-agent/next-item", { headers: headers() }, "next item"); return data.item || null; }
async function claim(id) { return jsonRequest(`/api/generation-items/${id}/claim`, { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ agentId: AGENT_ID }) }, "claim"); }
async function progress(id, value, stage) { await jsonRequest(`/api/generation-items/${id}/progress`, { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ progress: value, stage }) }, "progress"); }
async function fail(id, code, message) { await jsonRequest(`/api/generation-items/${id}/fail`, { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ code, message }) }, "fail"); }
async function complete(id, filePath) {
  const buffer = readFileSync(filePath); const form = new FormData(); form.append("file", new Blob([buffer], { type: "image/png" }), path.basename(filePath));
  return jsonRequest(`/api/generation-items/${id}/complete`, { method: "POST", headers: headers(), body: form }, "complete");
}

function extensionForContentType(contentType) {
  const type = String(contentType || "").split(";", 1)[0].trim().toLowerCase();
  if (type === "image/jpeg") return ".jpg"; if (type === "image/webp") return ".webp"; if (type === "image/gif") return ".gif"; if (type === "image/avif") return ".avif"; return ".png";
}
async function downloadAsset(assetId, targetBasePath) {
  const response = await fetch(`${BASE_URL}/api/library/${assetId}/content`);
  if (!response.ok) throw new Error(`download da referência ${assetId} falhou (${response.status})`);
  const filePath = `${targetBasePath}${extensionForContentType(response.headers.get("content-type"))}`;
  writeFileSync(filePath, Buffer.from(await response.arrayBuffer())); return filePath;
}

function promptFromRequest(request, attachmentLabels) {
  const controls = request.controls || {}; const dna = request.dna; const rules = Array.isArray(dna?.rules) ? dna.rules : [];
  return [
    "Create one photorealistic image for MAJUSTUDIO.", "", "USER DIRECTION:", request.prompt || "Preserve the visual reference and replace the subject with MAJU.", "",
    "CONTROLS:", `Composition: ${controls.composition || "free"}`, `Clothes: ${controls.clothes || "free"}`, `Scene: ${controls.scene || "free"}`, `Identity: ${controls.identity || "free"}`, "",
    dna ? "IDENTITY: Use the MAJU canonical identity described below and preserve it naturally." : "IDENTITY: Free; do not force MAJU identity.",
    dna ? `Canonical traits: ${JSON.stringify(dna.traits)}` : "", rules.length ? `Canonical rules:\n- ${rules.join("\n- ")}` : "", "",
    attachmentLabels.length ? `ATTACHMENTS IN ORDER:\n${attachmentLabels.map((label, index) => `${index + 1}. ${label}`).join("\n")}` : "ATTACHMENTS: none", "",
    "The first user reference is the visual authority unless the user direction explicitly changes clothes, scene or composition. Follow reference roles and per-item instructions. Return only the generated image.",
  ].filter(Boolean).join("\n");
}

async function prepareReferences(item) {
  const dir = path.join(TMP_DIR, item.id); mkdirSync(dir, { recursive: true });
  const files = []; const labels = []; const seen = new Set();
  const add = async (assetId, label) => { if (!assetId || seen.has(assetId)) return; seen.add(assetId); const base = path.join(dir, `${String(files.length + 1).padStart(2, "0")}-${assetId}`); files.push(await downloadAsset(assetId, base)); labels.push(label); };
  const request = item.request || {}; const dna = request.dna;
  if (dna?.authorityAssetIds?.face) await add(dna.authorityAssetIds.face, "MAJU face identity authority");
  const body = dna?.authorityAssetIds?.fullBody || dna?.authorityAssetIds?.halfBody; if (body) await add(body, "MAJU body identity authority");
  for (const reference of request.references || []) if (reference?.assetId) await add(reference.assetId, `Reference — ${reference.role}${reference.name ? ` — ${reference.name}` : ""}`);
  return { dir, files, labels };
}

async function processItem(item) {
  console.log(`\n=== Image item ${item.id} · run ${item.runId} · #${item.ordinal + 1} ===`);
  await claim(item.id); await heartbeat("working", JSON.stringify({ itemId: item.id, runId: item.runId, progress: 20 }));
  let live = { progress: 20, stage: "Agent assumiu" };
  const timer = setInterval(() => { void heartbeat("working", JSON.stringify({ itemId: item.id, runId: item.runId, ...live })).catch(() => {}); }, 5000); timer.unref?.();
  try {
    live = { progress: 30, stage: "Preparando referências" }; await progress(item.id, live.progress, live.stage);
    const prepared = await prepareReferences(item);
    live = { progress: 40, stage: "Enviando para geração" }; await progress(item.id, live.progress, live.stage);
    const resultPath = await generateInChatGPT({ text: promptFromRequest(item.request, prepared.labels), files: prepared.files, destDir: prepared.dir, onSubmitted: () => { live = { progress: 55, stage: "Gerando imagem" }; void progress(item.id, live.progress, live.stage).catch(() => {}); } });
    live = { progress: 80, stage: "Resultado recebido" }; await progress(item.id, live.progress, live.stage);
    live = { progress: 90, stage: "Salvando resultado" }; await progress(item.id, live.progress, live.stage);
    await complete(item.id, resultPath); console.log("100% · Concluído");
  } catch (error) {
    const classified = classifyError(error); console.error(`${classified.code}: ${classified.message}`); await fail(item.id, classified.code, classified.message).catch(() => {});
  } finally { clearInterval(timer); await heartbeat("idle", null).catch(() => {}); }
}

async function main() {
  acquireLock(); mkdirSync(TMP_DIR, { recursive: true }); const browser = probeBrowser();
  console.log("MAJUSTUDIO Image Agent V2"); console.log(`Studio: ${BASE_URL}`); console.log(`Chrome: ${browser.detail}`); await heartbeat("idle", JSON.stringify({ browser }));
  for (;;) {
    try { const item = await nextItem(); if (item) await processItem(item); else await heartbeat("idle", JSON.stringify({ browser: probeBrowser() })); }
    catch (error) { console.error("agent:", error instanceof Error ? error.message : error); }
    await sleep(POLL_MS);
  }
}

await main();
