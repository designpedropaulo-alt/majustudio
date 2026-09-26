#!/usr/bin/env node
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { generateBatchInChatGPT, generateInChatGPT, probeBrowser } from "./chatgpt-project.mjs";
import { probeGenerationTarget } from "./generation-readiness.mjs";
import { accessHeaders } from "./access-client.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, "../..");
const TMP_DIR = path.join(os.tmpdir(), "majustudio-image-agent");
const LOCK_PATH = path.join(os.tmpdir(), "majustudio-image-agent.lock");
const POLL_MS = 4000;
const MAX_POLL_BACKOFF_MS = 30_000;
const READINESS_RETRY_MS = 30_000;
const SESSION_STARTED_AT = new Date().toISOString();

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
const AGENT_ID = `mac-${os.hostname()}`;
if (!TOKEN) throw new Error("MAJUSTUDIO_AGENT_TOKEN ausente");

function auth(extra = {}) {
  return accessHeaders({ Authorization: `Bearer ${TOKEN}`, ...extra });
}

async function api(pathname, init = {}, label = "request") {
  const response = await fetch(`${BASE_URL}${pathname}`, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${label} falhou (${response.status}): ${data.error || data.message || "erro"}`);
  return data;
}

function lock() {
  const create = () => {
    const fd = openSync(LOCK_PATH, "wx");
    try { writeFileSync(fd, String(process.pid)); } finally { closeSync(fd); }
  };
  try {
    create();
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    let pid = 0;
    try { pid = Number(readFileSync(LOCK_PATH, "utf8")); } catch {}
    try {
      if (pid > 0) process.kill(pid, 0);
      throw new Error(`Outro Image Agent já está rodando (PID ${pid}).`);
    } catch (probe) {
      if (probe instanceof Error && probe.message.startsWith("Outro Image Agent")) throw probe;
    }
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
  await api("/api/generation-agent/heartbeat", {
    method: "POST",
    headers: auth({ "Content-Type": "application/json" }),
    body: JSON.stringify({ state, detail }),
  }, "heartbeat");
}

async function nextItem() {
  for (;;) {
    const item = (await api("/api/generation-agent/next-item", { headers: auth() }, "next item")).item || null;
    if (!item) return null;
    const createdAt = Date.parse(String(item.createdAt || ""));
    const sessionStartedAt = Date.parse(SESSION_STARTED_AT);
    if (Number.isFinite(createdAt) && Number.isFinite(sessionStartedAt) && createdAt < sessionStartedAt) {
      console.log(`Ignorando job antigo ${item.id} criado antes desta sessão do Agent.`);
      await fail(item.id, "agent_session_expired", "Geração antiga encerrada ao iniciar uma nova sessão do Image Agent. Clique em Gerar imagem novamente se ainda quiser executar este job.");
      continue;
    }
    return item;
  }
}

async function loadRun(runId) {
  return (await api(`/api/generation-runs/${runId}`, { headers: auth() }, "load run")).run || null;
}

async function claim(id) {
  return api(`/api/generation-items/${id}/claim`, {
    method: "POST",
    headers: auth({ "Content-Type": "application/json" }),
    body: JSON.stringify({ agentId: AGENT_ID }),
  }, "claim");
}

async function progress(id, value, stage) {
  return api(`/api/generation-items/${id}/progress`, {
    method: "POST",
    headers: auth({ "Content-Type": "application/json" }),
    body: JSON.stringify({ progress: value, stage }),
  }, "progress");
}

async function fail(id, code, message) {
  return api(`/api/generation-items/${id}/fail`, {
    method: "POST",
    headers: auth({ "Content-Type": "application/json" }),
    body: JSON.stringify({ code, message }),
  }, "fail");
}

async function progressMany(items, value, stage) {
  for (const item of items) await progress(item.id, value, stage);
}

async function failActiveRunItems(runId, code, message) {
  try {
    const latest = await loadRun(runId);
    const active = (latest?.items || []).filter((item) => ["pending", "claimed", "running"].includes(item.status));
    for (const item of active) await fail(item.id, code, message).catch(() => {});
  } catch {}
}

function mimeForImagePath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".avif") return "image/avif";
  return "image/png";
}

async function complete(id, filePath) {
  const form = new FormData();
  form.append("file", new Blob([readFileSync(filePath)], { type: mimeForImagePath(filePath) }), path.basename(filePath));
  return api(`/api/generation-items/${id}/complete`, { method: "POST", headers: auth(), body: form }, "complete");
}

function extension(contentType) {
  const type = String(contentType || "").split(";", 1)[0].toLowerCase();
  if (type === "image/jpeg") return ".jpg";
  if (type === "image/webp") return ".webp";
  if (type === "image/avif") return ".avif";
  if (type === "video/mp4") return ".mp4";
  if (type === "video/quicktime") return ".mov";
  if (type === "video/x-m4v") return ".m4v";
  return ".png";
}

async function downloadAsset(assetId, basePath) {
  const response = await fetch(`${BASE_URL}/api/assets/${assetId}/content`, { headers: accessHeaders() });
  if (!response.ok) throw new Error(`download da referência ${assetId} falhou (${response.status})`);
  const contentType = String(response.headers.get("content-type") || "application/octet-stream").split(";", 1)[0].toLowerCase();
  const filePath = `${basePath}${extension(contentType)}`;
  writeFileSync(filePath, Buffer.from(await response.arrayBuffer()));
  return { filePath, contentType };
}

function extractVideoFrame(videoPath, outputPath) {
  const probe = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
  if (probe.error || probe.status !== 0) throw new Error("ffmpeg não encontrado no Mac; necessário para extrair o frame automático do vídeo.");
  const result = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", "0.5", "-i", videoPath, "-frames:v", "1", "-q:v", "2", outputPath], { encoding: "utf8" });
  if (result.error || result.status !== 0 || !existsSync(outputPath)) throw new Error(`Falha ao extrair frame do vídeo: ${result.stderr || result.error?.message || "ffmpeg"}`);
  return outputPath;
}

function buildPrompt(request, labels) {
  const dna = request.dna;
  const rules = Array.isArray(dna?.rules) ? dna.rules : [];

  if (request.purpose === "video_anchor") {
    return [
      "PRIORITY ORDER: MAJU DNA identity > user text direction > external visual references.",
      request.prompt,
      dna ? "MAJU IDENTITY AUTHORITY is the attached Identity Board after the source frame and is absolute authority for who MAJU is." : "",
      dna ? `Canonical traits: ${JSON.stringify(dna.traits)}` : "",
      rules.length ? `Canonical rules:\n- ${rules.join("\n- ")}` : "",
      labels.length ? `ATTACHMENTS IN ORDER:\n${labels.map((label, index) => `${index + 1}. ${label}`).join("\n")}` : "",
      "Return only one photorealistic anchor image.",
    ].filter(Boolean).join("\n\n");
  }

  return [
    "Create one photorealistic image for MAJUSTUDIO.",
    "PRIORITY ORDER — MUST FOLLOW:",
    "1. MAJU DNA is the highest authority for identity, face, body, skin, hair identity and canonical proportions.",
    "2. USER TEXT is the authority for requested changes, exceptions and explicit instructions.",
    "3. EXTERNAL REFERENCES are visual authorities for composition, pose, clothing, scene, framing, lighting and style unless they conflict with DNA or user text.",
    "USER DIRECTION:",
    request.prompt || "Preserve the requested visual reference attributes while keeping MAJU identity.",
    "CONTROLS:",
    `Composition: ${request.controls?.composition || "free"}`,
    `Clothes: ${request.controls?.clothes || "free"}`,
    `Scene: ${request.controls?.scene || "free"}`,
    `Identity: ${request.controls?.identity || "free"}`,
    dna ? "IDENTITY: Preserve the MAJU canonical identity naturally." : "IDENTITY: Free.",
    dna ? `Canonical traits: ${JSON.stringify(dna.traits)}` : "",
    rules.length ? `Canonical rules:\n- ${rules.join("\n- ")}` : "",
    labels.length ? `ATTACHMENTS IN ORDER:\n${labels.map((label, index) => `${index + 1}. ${label}`).join("\n")}` : "ATTACHMENTS: none",
    "Per-item instructions override only the explicitly requested visual element. Return only the generated image.",
  ].filter(Boolean).join("\n\n");
}

function buildBatchPrompt(run, labels) {
  const items = [...(run.items || [])].filter((item) => item.request?.purpose === "output").sort((a, b) => a.ordinal - b.ordinal);
  const first = items[0]?.request;
  const dna = first?.dna;
  const rules = Array.isArray(dna?.rules) ? dna.rules : [];
  const directions = items.map((item, index) => {
    const text = String(item.request?.prompt || "Preserve the visual reference while keeping MAJU identity.").trim();
    return `OUTPUT ${index + 1}: use BATCH REFERENCE ${index + 1} as the visual authority for that output. Direction: ${text}`;
  });
  return [
    `Create exactly ${items.length} separate photorealistic images for MAJUSTUDIO in this single request.`,
    "BATCH RULES — MUST FOLLOW:",
    `1. Generate exactly ${items.length} individual image outputs, one per BATCH REFERENCE, in the same order.`,
    "2. Do not combine references into a collage, grid, contact sheet or one shared scene.",
    "3. Each output must be a separate generated image.",
    "4. MAJU DNA is the highest authority for identity, face, body, skin, hair identity and canonical proportions.",
    "5. Each BATCH REFERENCE is the visual authority only for its corresponding output's composition, pose, clothing, scene, framing, lighting and style unless it conflicts with DNA or user text.",
    "CONTROLS FOR EVERY OUTPUT:",
    `Composition: ${first?.controls?.composition || "free"}`,
    `Clothes: ${first?.controls?.clothes || "free"}`,
    `Scene: ${first?.controls?.scene || "free"}`,
    `Identity: ${first?.controls?.identity || "free"}`,
    dna ? `Canonical traits: ${JSON.stringify(dna.traits)}` : "",
    rules.length ? `Canonical rules:\n- ${rules.join("\n- ")}` : "",
    labels.length ? `ATTACHMENTS IN ORDER:\n${labels.map((label, index) => `${index + 1}. ${label}`).join("\n")}` : "",
    "OUTPUT DIRECTIONS:",
    directions.join("\n"),
    `Return exactly ${items.length} generated images and no prose.`,
  ].filter(Boolean).join("\n\n");
}

function dnaAttachments(dna) {
  const identityBoard = dna?.authorityAssetIds?.identityBoard;
  return identityBoard ? [[identityBoard, "MAJU IDENTITY BOARD — sole canonical visual identity authority"]] : [];
}

async function prepare(item) {
  const dir = path.join(TMP_DIR, item.id);
  mkdirSync(dir, { recursive: true });
  const files = [];
  const labels = [];
  const seen = new Set();

  const add = async (assetId, label, { sourceFrame = false } = {}) => {
    if (!assetId || seen.has(`${assetId}:${sourceFrame}`)) return;
    seen.add(`${assetId}:${sourceFrame}`);
    const downloaded = await downloadAsset(assetId, path.join(dir, `${String(files.length + 1).padStart(2, "0")}-${assetId}`));
    if (sourceFrame && downloaded.contentType.startsWith("video/")) {
      const framePath = extractVideoFrame(downloaded.filePath, path.join(dir, "00-source-frame.jpg"));
      files.push(framePath);
      labels.push("SOURCE VIDEO FRAME — visual authority for framing, pose, clothing, environment and visible scene");
      return;
    }
    files.push(downloaded.filePath);
    labels.push(label);
  };

  if (item.request?.purpose === "video_anchor") {
    const source = (item.request?.references || []).find((reference) => reference?.role === "source" && reference?.assetId);
    if (!source?.assetId) throw new Error("Vídeo fonte ausente para criação automática da âncora.");
    await add(source.assetId, "SOURCE VIDEO FRAME", { sourceFrame: true });
  }

  for (const [assetId, label] of dnaAttachments(item.request?.dna)) await add(assetId, label);

  if (item.request?.purpose !== "video_anchor") {
    for (const reference of item.request?.references || []) {
      if (reference?.assetId) await add(reference.assetId, `External reference — ${reference.role}${reference.name ? ` — ${reference.name}` : ""}`);
    }
  }

  return { dir, files, labels };
}

async function prepareBatch(run) {
  const items = [...(run.items || [])].filter((item) => item.request?.purpose === "output").sort((a, b) => a.ordinal - b.ordinal);
  if (!items.length) throw new Error("batch sem itens de saída");
  const dir = path.join(TMP_DIR, `batch-${run.id}`);
  mkdirSync(dir, { recursive: true });
  const files = [];
  const labels = [];
  const seen = new Set();

  const add = async (assetId, label, key = assetId) => {
    if (!assetId || seen.has(key)) return;
    seen.add(key);
    const downloaded = await downloadAsset(assetId, path.join(dir, `${String(files.length + 1).padStart(2, "0")}-${assetId}`));
    files.push(downloaded.filePath);
    labels.push(label);
  };

  for (const [assetId, label] of dnaAttachments(items[0].request?.dna)) await add(assetId, label, `dna:${assetId}`);

  const shared = (items[0].request?.references || []).filter((reference) => reference?.assetId && reference?.sourceKind !== "reference_batch");
  for (const reference of shared) {
    await add(reference.assetId, `SHARED REFERENCE — ${reference.role}${reference.name ? ` — ${reference.name}` : ""}`, `shared:${reference.assetId}`);
  }

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const reference = (item.request?.references || []).find((entry) => entry?.assetId && entry?.sourceKind === "reference_batch");
    if (!reference?.assetId) throw new Error(`batch reference ${index + 1} ausente`);
    await add(reference.assetId, `BATCH REFERENCE ${index + 1}${reference.name ? ` — ${reference.name}` : ""}`, `batch:${index}:${reference.assetId}`);
  }

  return { dir, files, labels, items };
}

function classify(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/provider_refusal/i.test(message)) return { code: "chatgpt_refusal", message };
  if (/provider_generation_failed/i.test(message)) return { code: "chatgpt_generation_failed", message };
  if (/project_not_found|project_url_not_active/i.test(message)) return { code: "chatgpt_project_not_found", message };
  if (/anex|upload|arquivo/i.test(message)) return { code: "chatgpt_attachment", message };
  if (/composer|prompt|botão de envio|envio do ChatGPT/i.test(message)) return { code: "chatgpt_composer", message };
  if (/timeout|tempo esgotado/i.test(message)) return { code: "timeout", message };
  if (/fetch failed|ECONN|ENOTFOUND|network|DNS/i.test(message)) return { code: "network", message };
  if (/ffmpeg|extrair frame/i.test(message)) return { code: "frame_extract", message };
  if (/download/i.test(message)) return { code: "download", message };
  return { code: "agent_error", message };
}

async function processItem(item) {
  console.log(`\n=== Item ${item.ordinal + 1} · run ${item.runId} · ${item.request?.purpose || "output"} ===`);
  await claim(item.id);
  let live = { progress: 20, stage: "Agent assumiu" };
  let preparedDir = "";
  const timer = setInterval(() => {
    void heartbeat("working", JSON.stringify({ itemId: item.id, runId: item.runId, ...live })).catch(() => {});
  }, 5000);
  timer.unref?.();

  try {
    live = { progress: 30, stage: item.request?.purpose === "video_anchor" ? "Extraindo frame do vídeo" : "Preparando referências" };
    await progress(item.id, live.progress, live.stage);
    const prepared = await prepare(item);
    preparedDir = prepared.dir;

    live = { progress: 40, stage: "Enviando para geração" };
    await progress(item.id, live.progress, live.stage);

    const resultPath = await generateInChatGPT({
      text: buildPrompt(item.request, prepared.labels),
      files: prepared.files,
      destDir: prepared.dir,
      onSubmitted: () => {
        live = { progress: 55, stage: item.request?.purpose === "video_anchor" ? "Criando âncora MAJU" : "Gerando imagem" };
        void progress(item.id, live.progress, live.stage).catch(() => {});
      },
      onImageDetected: () => {
        live = { progress: 70, stage: "Imagem pronta" };
        void progress(item.id, live.progress, live.stage).catch(() => {});
      },
      onDownloadStarted: () => {
        live = { progress: 78, stage: "Baixando resultado" };
        void progress(item.id, live.progress, live.stage).catch(() => {});
      },
    });

    live = { progress: 85, stage: "Resultado recebido" };
    await progress(item.id, live.progress, live.stage);
    live = { progress: 92, stage: "Salvando resultado" };
    await progress(item.id, live.progress, live.stage);
    await complete(item.id, resultPath);
    console.log("100% · Concluído");
  } catch (error) {
    const classified = classify(error);
    console.error(`${classified.code}: ${classified.message}`);
    await fail(item.id, classified.code, classified.message).catch(() => {});
  } finally {
    clearInterval(timer);
    if (preparedDir) {
      try { rmSync(preparedDir, { recursive: true, force: true }); } catch {}
    }
    await heartbeat("idle", null).catch(() => {});
  }
}

async function processImageBatch(seedItem) {
  const run = await loadRun(seedItem.runId);
  const batchItems = [...(run?.items || [])]
    .filter((item) => item.request?.purpose === "output" && item.request?.kind === "image_batch")
    .sort((a, b) => a.ordinal - b.ordinal);
  if (!run || !batchItems.length) throw new Error(`image batch ${seedItem.runId} não encontrado`);

  let live = { progress: 20, stage: `Preparando lote · 0/${batchItems.length}` };
  let preparedDir = "";
  const timer = setInterval(() => {
    void heartbeat("working", JSON.stringify({ runId: run.id, batch: true, itemCount: batchItems.length, ...live })).catch(() => {});
  }, 5000);
  timer.unref?.();

  try {
    for (const item of batchItems) {
      if (item.status === "pending") await claim(item.id);
    }

    live = { progress: 30, stage: `Preparando ${batchItems.length} referências` };
    await progressMany(batchItems, live.progress, live.stage);
    const prepared = await prepareBatch(run);
    preparedDir = prepared.dir;

    live = { progress: 40, stage: `Enviando lote único · ${batchItems.length} imagens` };
    await progressMany(batchItems, live.progress, live.stage);

    const resultPaths = await generateBatchInChatGPT({
      text: buildBatchPrompt(run, prepared.labels),
      files: prepared.files,
      destDir: prepared.dir,
      expectedCount: batchItems.length,
      onSubmitted: () => {
        live = { progress: 55, stage: `Gerando lote · 0/${batchItems.length}` };
        void progressMany(batchItems, live.progress, live.stage).catch(() => {});
      },
      onImageDetected: (count) => {
        const value = Math.min(75, 55 + Math.round((20 * count) / batchItems.length));
        live = { progress: value, stage: `Gerando lote · ${count}/${batchItems.length} imagens prontas` };
        void progressMany(batchItems, live.progress, live.stage).catch(() => {});
      },
      onDownloadStarted: (count) => {
        live = { progress: Math.max(live.progress, 76), stage: `Baixando lote · ${count}/${batchItems.length}` };
        void progressMany(batchItems, live.progress, live.stage).catch(() => {});
      },
    });

    if (resultPaths.length !== batchItems.length) throw new Error(`batch_result_count_mismatch:${resultPaths.length}:${batchItems.length}`);

    live = { progress: 85, stage: `Lote recebido · ${batchItems.length}/${batchItems.length}` };
    await progressMany(batchItems, live.progress, live.stage);
    live = { progress: 92, stage: "Salvando lote no Studio" };
    await progressMany(batchItems, live.progress, live.stage);

    for (let index = 0; index < batchItems.length; index += 1) {
      await complete(batchItems[index].id, resultPaths[index]);
    }
    console.log(`100% · Lote concluído · ${batchItems.length}/${batchItems.length}`);
  } catch (error) {
    const classified = classify(error);
    console.error(`${classified.code}: ${classified.message}`);
    await failActiveRunItems(run.id, classified.code, classified.message);
  } finally {
    clearInterval(timer);
    if (preparedDir) {
      try { rmSync(preparedDir, { recursive: true, force: true }); } catch {}
    }
    await heartbeat("idle", null).catch(() => {});
  }
}

async function main() {
  lock();
  try { rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
  mkdirSync(TMP_DIR, { recursive: true });
  let readiness = probeGenerationTarget();
  let nextReadinessAt = Date.now() + READINESS_RETRY_MS;
  let pollDelay = POLL_MS;
  let lastLoggedError = "";
  console.log("MAJUSTUDIO Image Agent V6");
  console.log(`Studio: ${BASE_URL}`);
  console.log(`Project: ${String(process.env.CHATGPT_MAJU_PROJECT_NAME || "MAJUSTUDIO")}`);
  console.log(`Session: ${SESSION_STARTED_AT}`);
  console.log(`Generation target: ${readiness.detail}`);
  await heartbeat(readiness.ok ? "idle" : "error", JSON.stringify({ browser: probeBrowser(), readiness, sessionStartedAt: SESSION_STARTED_AT }));

  for (;;) {
    try {
      if (!readiness.ok) {
        if (Date.now() >= nextReadinessAt) {
          readiness = probeGenerationTarget();
          nextReadinessAt = Date.now() + READINESS_RETRY_MS;
        }
        await heartbeat(readiness.ok ? "idle" : "error", JSON.stringify({ browser: probeBrowser(), readiness, sessionStartedAt: SESSION_STARTED_AT }));
      } else {
        const item = await nextItem();
        if (item?.request?.kind === "image_batch" && item?.request?.purpose === "output") await processImageBatch(item);
        else if (item) await processItem(item);
        else await heartbeat("idle", JSON.stringify({ browser: probeBrowser(), readiness, sessionStartedAt: SESSION_STARTED_AT }));
      }
      pollDelay = POLL_MS;
      lastLoggedError = "";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== lastLoggedError) console.error("agent:", message);
      lastLoggedError = message;
      pollDelay = Math.min(MAX_POLL_BACKOFF_MS, Math.max(POLL_MS, pollDelay * 2));
      await heartbeat("error", message).catch(() => {});
    }
    await sleep(pollDelay);
  }
}

await main();
