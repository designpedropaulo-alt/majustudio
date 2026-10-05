import { Hono } from "hono";
import { parseCanvasBoard, type CanvasNode } from "../shared/canvas";
import type { GenerationPreflightSnapshot } from "../shared/generation";
import type { GenerationJob, GenerationRequest, GenerationResult, ProviderReferenceImage } from "../shared/generation-execution";
import { provenanceFrom } from "../shared/generation-provenance";
import { identityPlanFromPreflight } from "../shared/identity-execution";
import { sanitizeImageControls } from "../shared/image-generation-controls";
import { DEFAULT_IMAGE_GENERATION_CONFIG, estimatedImageCredits, parseImageGenerationConfig } from "../shared/image-generation-config";
import { appendGeneratedCanvasResult } from "./generation-canvas-append";
import { getImageProvider } from "./generation-providers";

type Bindings = { DB: D1Database; MEDIA: R2Bucket; POYO_API_KEY?: string; POYO_BASE_URL?: string; ENABLE_PAID_IMAGE_PROVIDER?: string };
type PreflightRow = { snapshot_json: string };
type JobRow = { id: string; project_id: string; preflight_id: string; source_node_id: string; kind: GenerationJob["kind"]; status: GenerationJob["status"]; idempotency_key: string; provider_key: string | null; error_code: string | null; created_at: string; started_at: string | null; finished_at: string | null };
type ResultRow = { id: string; job_id: string; project_id: string; source_node_id: string; result_node_id: string; mime_type: string; size_bytes: number; width: number | null; height: number | null; created_at: string };
type StoredAsset = { r2_key: string; mime_type: string };

export const generationExecutionRoutes = new Hono<{ Bindings: Bindings }>();
const jobDto = (row: JobRow): GenerationJob => ({ id: row.id, projectId: row.project_id, preflightId: row.preflight_id, sourceNodeId: row.source_node_id, kind: row.kind, status: row.status, idempotencyKey: row.idempotency_key, providerKey: row.provider_key, errorCode: row.error_code, createdAt: row.created_at, startedAt: row.started_at, finishedAt: row.finished_at });
const resultDto = (row: ResultRow): GenerationResult => ({ id: row.id, jobId: row.job_id, projectId: row.project_id, sourceNodeId: row.source_node_id, resultNodeId: row.result_node_id, assetUrl: `/api/generation-results/${row.id}/media`, mimeType: row.mime_type, sizeBytes: row.size_bytes, width: row.width, height: row.height, createdAt: row.created_at });

async function loadReferenceInputs(env: Bindings, preflight: GenerationPreflightSnapshot): Promise<ProviderReferenceImage[]> {
  const seen = new Set<string>();
  const references: ProviderReferenceImage[] = [];
  for (const reference of preflight.references) {
    const assetId = reference.assetId;
    if (!assetId || reference.mediaKind !== "image" || seen.has(assetId)) continue;
    seen.add(assetId);
    const input = await env.DB.prepare("SELECT r2_key,mime_type FROM canvas_input_assets WHERE id=?1 AND project_id=?2").bind(assetId, preflight.projectId).first<StoredAsset>();
    const result = input ?? await env.DB.prepare("SELECT r2_key,mime_type FROM generation_results WHERE id=?1 AND project_id=?2").bind(assetId, preflight.projectId).first<StoredAsset>();
    const asset = result ?? await env.DB.prepare("SELECT r2_key,mime_type FROM library_assets WHERE id=?1").bind(assetId).first<StoredAsset>();
    if (!asset) throw new Error("generation_reference_not_found");
    const object = await env.MEDIA.get(asset.r2_key);
    if (!object) throw new Error("generation_reference_blob_not_found");
    if (object.size > 10 * 1024 * 1024) throw new Error("generation_reference_too_large");
    references.push({ assetId, role: reference.role, name: reference.name, mimeType: asset.mime_type.split(";")[0], bytes: new Uint8Array(await object.arrayBuffer()) });
  }
  return references;
}

async function run(env: Bindings, jobId: string, request: GenerationRequest) {
  const startedAt = new Date().toISOString();
  const provider = getImageProvider({ POYO_API_KEY: env.POYO_API_KEY, POYO_BASE_URL: env.POYO_BASE_URL, ENABLE_PAID_IMAGE_PROVIDER: env.ENABLE_PAID_IMAGE_PROVIDER });
  const controls = sanitizeImageControls(request.preflight.controls);
  const identity = identityPlanFromPreflight(request.preflight);
  if (request.preflight.controls.identity === "maju" && (identity.authority !== "canonical" || !request.preflight.dna)) {
    throw new Error("maju_dna_required");
  }
  if (request.preflight.controls.identity === "maju" && !identity.identityBoardAssetId) {
    throw new Error("maju_identity_board_required");
  }
  if (request.preflight.controls.identity === "maju" && !request.preflight.references.some((ref) => ref.assetId === identity.identityBoardAssetId && ref.role === "identity")) {
    throw new Error("maju_identity_reference_required");
  }
  const imageGenerationConfig = parseImageGenerationConfig(request.imageGenerationConfig ?? request.preflight.imageGenerationConfig) ?? { ...DEFAULT_IMAGE_GENERATION_CONFIG };
  const estimatedCredits = estimatedImageCredits(imageGenerationConfig);
  await env.DB.prepare("UPDATE generation_jobs SET status='running',provider_key=?2,started_at=?3 WHERE id=?1").bind(jobId, provider.key, startedAt).run();
  let key: string | null = null;
  let libraryKey: string | null = null;

  try {
    const inputs = provider.key === "mock-image-v1" ? { references: [] } : { references: await loadReferenceInputs(env, request.preflight) };
    const output = await provider.generate(request, inputs);
    const actualCredits = typeof output.metadata.actualCredits === "number" ? output.metadata.actualCredits : null;
    const resultMetadata = { ...output.metadata, providerKey: provider.key, imageGenerationConfig, estimatedCredits, actualCredits };
    const resultId = crypto.randomUUID();
    const resultNodeId = crypto.randomUUID();
    const libraryAssetId = crypto.randomUUID();
    const libraryName = request.prompt.trim().slice(0, 120) || "Imagem gerada";
    key = `generation-results/${request.projectId}/${jobId}/${resultId}.png`;
    libraryKey = `library/generated_image/${libraryAssetId}.png`;
    await env.MEDIA.put(key, output.bytes, { httpMetadata: { contentType: output.mimeType } });
    await env.MEDIA.put(libraryKey, output.bytes, { httpMetadata: { contentType: output.mimeType } });
    const canvasRow = await env.DB.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1").bind(request.projectId).first<{ board_json: string }>();
    const board = canvasRow ? parseCanvasBoard(JSON.parse(canvasRow.board_json)) : null;
    if (!board) throw new Error("canvas_not_saved");
    const source = board.nodes.find((node) => node.id === request.sourceNodeId);
    if (!source) throw new Error("source_node_not_found");
    const node: CanvasNode = {
      id: resultNodeId, kind: "result_image", x: source.x + 360, y: source.y, title: "Resultado imagem", text: "",
      composition: controls.composition, clothes: controls.clothes, scene: controls.scene, identity: identity.authority === "canonical" ? "maju" : "free",
      assetId: resultId, assetUrl: `/api/generation-results/${resultId}/media`, assetMediaKind: "image", runId: jobId,
      runStatus: "completed", progress: 100, stage: "Concluído", imageGenerationConfig, estimatedCredits, actualCredits,
    };
    const resultEdge = { id: crypto.randomUUID(), source: request.sourceNodeId, target: resultNodeId, role: "result" as const };
    const finishedAt = new Date().toISOString();
    const provenance = provenanceFrom(request, resultId, provider.key, { controls, identity, imageGenerationConfig, estimatedCredits, actualCredits, width: output.width, height: output.height, mimeType: output.mimeType });
    provenance.provider.model = typeof output.metadata.providerModel === "string" ? output.metadata.providerModel : null;

    await env.DB.batch([
      env.DB.prepare("INSERT INTO generation_results(id,job_id,project_id,source_node_id,result_node_id,r2_key,mime_type,size_bytes,width,height,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)").bind(resultId, jobId, request.projectId, request.sourceNodeId, resultNodeId, key, output.mimeType, output.bytes.byteLength, output.width, output.height, JSON.stringify({ ...resultMetadata, identityAuthority: identity.authority }), finishedAt),
      env.DB.prepare("INSERT INTO library_assets(id,name,kind,identity_variant,identity_role,mime_type,size_bytes,r2_key,created_at,favorite,source_type,source_ref) VALUES(?1,?2,'generated_image',NULL,NULL,?3,?4,?5,?6,0,'generated',?7)").bind(libraryAssetId, libraryName, output.mimeType, output.bytes.byteLength, libraryKey, finishedAt, resultId),
      env.DB.prepare("INSERT INTO generation_provenance(result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)").bind(resultId, JSON.stringify(provenance.request), JSON.stringify(request.preflight), provenance.dna ? JSON.stringify(provenance.dna) : null, JSON.stringify(provenance.references), provenance.provider.key, provenance.provider.model, JSON.stringify(provenance.parameters), provenance.createdAt),
      appendGeneratedCanvasResult(env.DB, request.projectId, node, resultEdge, finishedAt),
      env.DB.prepare("UPDATE generation_jobs SET status='succeeded',finished_at=?2 WHERE id=?1").bind(jobId, finishedAt),
    ]);
  } catch (error) {
    if (key) await env.MEDIA.delete(key).catch(() => {});
    if (libraryKey) await env.MEDIA.delete(libraryKey).catch(() => {});
    const finishedAt = new Date().toISOString();
    const code = error instanceof Error ? error.message.slice(0, 300) : "generation_failed";
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1").bind(jobId, code, finishedAt).run();
    throw error;
  }
}

generationExecutionRoutes.post("/generation-jobs", async (c) => {
  const body: { preflightId?: unknown; idempotencyKey?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.preflightId !== "string" || typeof body.idempotencyKey !== "string" || !body.idempotencyKey.trim()) return c.json({ error: "invalid_generation_request" }, 400);
  const row = await c.env.DB.prepare("SELECT snapshot_json FROM generation_preflights WHERE id=?1").bind(body.preflightId).first<PreflightRow>();
  if (!row) return c.json({ error: "preflight_not_found" }, 404);
  let preflight: GenerationPreflightSnapshot;
  try { preflight = JSON.parse(row.snapshot_json) as GenerationPreflightSnapshot; } catch { return c.json({ error: "invalid_preflight_snapshot" }, 500); }
  if (!preflight.ready) return c.json({ error: "preflight_not_ready", issues: preflight.issues }, 409);
  if (preflight.kind !== "image") return c.json({ error: "kind_not_supported_yet" }, 409);
  const imageGenerationConfig = parseImageGenerationConfig(preflight.imageGenerationConfig);
  if (!imageGenerationConfig) return c.json({ error: "invalid_image_generation_config" }, 400);
  const existing = await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE project_id=?1 AND idempotency_key=?2").bind(preflight.projectId, body.idempotencyKey).first<JobRow>();
  if (existing) {
    if (existing.preflight_id !== preflight.id) return c.json({ error: "idempotency_key_conflict" }, 409);
    const result = await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(existing.id).first<ResultRow>();
    return c.json({ job: jobDto(existing), result: result ? resultDto(result) : null, reused: true });
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const request: GenerationRequest = { version: 1, projectId: preflight.projectId, preflightId: preflight.id, sourceNodeId: preflight.sourceNodeId, kind: preflight.kind, prompt: preflight.prompt, preflight, imageGenerationConfig };
  await c.env.DB.prepare("INSERT INTO generation_jobs(id,project_id,preflight_id,source_node_id,kind,status,idempotency_key,request_json,created_at) VALUES(?1,?2,?3,?4,?5,'queued',?6,?7,?8)").bind(id, preflight.projectId, preflight.id, preflight.sourceNodeId, preflight.kind, body.idempotencyKey, JSON.stringify(request), now).run();
  try { await run(c.env, id, request); } catch {}
  const job = await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE id=?1").bind(id).first<JobRow>();
  const result = await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(id).first<ResultRow>();
  return c.json({ job: jobDto(job!), result: result ? resultDto(result) : null, reused: false }, job?.status === "succeeded" ? 201 : 500);
});

generationExecutionRoutes.get("/generation-jobs/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE id=?1").bind(c.req.param("id")).first<JobRow>();
  if (!row) return c.json({ error: "job_not_found" }, 404);
  const result = await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(row.id).first<ResultRow>();
  return c.json({ job: jobDto(row), result: result ? resultDto(result) : null });
});

generationExecutionRoutes.get("/generation-results/:id/media", async (c) => {
  const row = await c.env.DB.prepare("SELECT r2_key,mime_type FROM generation_results WHERE id=?1").bind(c.req.param("id")).first<{ r2_key: string; mime_type: string }>();
  if (!row) return c.json({ error: "result_not_found" }, 404);
  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "result_blob_not_found" }, 404);
  return new Response(object.body, { headers: { "Content-Type": row.mime_type, "Cache-Control": "private, max-age=31536000, immutable" } });
});
