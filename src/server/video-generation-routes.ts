import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../shared/canvas";
import type { GenerationPreflightSnapshot, GenerationReferenceSnapshot } from "../shared/generation";
import type {
  GenerationJob,
  GenerationRequest,
  GenerationResult,
  ProviderMotionTransferInputs,
  ProviderReferenceImage,
  ProviderVideoInput,
} from "../shared/generation-execution";
import { provenanceFrom } from "../shared/generation-provenance";
import { DEFAULT_MOTION_VIDEO_CONFIG, estimatedMotionCredits, parseMotionVideoGenerationConfig } from "../shared/video-generation-config";
import { PoyoKlingMotionTransferProvider } from "./poyo-motion-transfer-provider";

type Bindings = { DB: D1Database; MEDIA: R2Bucket; POYO_API_KEY?: string; POYO_BASE_URL?: string };
type PreflightRow = { snapshot_json: string };
type JobRow = {
  id: string; project_id: string; preflight_id: string; source_node_id: string; kind: GenerationJob["kind"];
  status: GenerationJob["status"]; idempotency_key: string; provider_key: string | null; error_code: string | null;
  created_at: string; started_at: string | null; finished_at: string | null;
};
type ResultRow = {
  id: string; job_id: string; project_id: string; source_node_id: string; result_node_id: string;
  mime_type: string; size_bytes: number; width: number | null; height: number | null; created_at: string;
};
type StoredAsset = { r2_key: string; mime_type: string; size_bytes: number; duration_seconds: number | null };

export const videoGenerationRoutes = new Hono<{ Bindings: Bindings }>();

const jobDto = (row: JobRow): GenerationJob => ({
  id: row.id,
  projectId: row.project_id,
  preflightId: row.preflight_id,
  sourceNodeId: row.source_node_id,
  kind: row.kind,
  status: row.status,
  idempotencyKey: row.idempotency_key,
  providerKey: row.provider_key,
  errorCode: row.error_code,
  createdAt: row.created_at,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
});

const resultDto = (row: ResultRow): GenerationResult => ({
  id: row.id,
  jobId: row.job_id,
  projectId: row.project_id,
  sourceNodeId: row.source_node_id,
  resultNodeId: row.result_node_id,
  assetUrl: `/api/generation-results/${row.id}/media`,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  width: row.width,
  height: row.height,
  createdAt: row.created_at,
});

async function storedAsset(env: Bindings, reference: GenerationReferenceSnapshot, projectId: string): Promise<StoredAsset> {
  if (!reference.assetId) throw new Error("motion_reference_missing");
  const input = await env.DB.prepare(
    "SELECT r2_key,mime_type,size_bytes,duration_seconds FROM canvas_input_assets WHERE id=?1 AND project_id=?2",
  ).bind(reference.assetId, projectId).first<StoredAsset>();
  if (input) return input;

  const generated = await env.DB.prepare(
    `SELECT r2_key,mime_type,size_bytes,
            CAST(json_extract(metadata_json,'$.outputDurationSeconds') AS REAL) AS duration_seconds
     FROM generation_results WHERE id=?1 AND project_id=?2`,
  ).bind(reference.assetId, projectId).first<StoredAsset>();
  if (generated) return generated;

  const library = await env.DB.prepare(
    "SELECT r2_key,mime_type,size_bytes,NULL AS duration_seconds FROM library_assets WHERE id=?1",
  ).bind(reference.assetId).first<StoredAsset>();
  if (library) return library;
  throw new Error("motion_reference_not_found");
}

async function loadInputs(env: Bindings, preflight: GenerationPreflightSnapshot): Promise<ProviderMotionTransferInputs> {
  const anchorRef = preflight.references.find((reference) => reference.role === "anchor" && reference.mediaKind === "image");
  const sourceRef = preflight.references.find((reference) => reference.role === "source" && reference.mediaKind === "video");
  if (!anchorRef?.assetId) throw new Error("motion_anchor_missing");
  if (!sourceRef?.assetId) throw new Error("motion_source_missing");

  const [anchorAsset, sourceAsset] = await Promise.all([
    storedAsset(env, anchorRef, preflight.projectId),
    storedAsset(env, sourceRef, preflight.projectId),
  ]);
  const [anchorObject, sourceObject] = await Promise.all([
    env.MEDIA.get(anchorAsset.r2_key),
    env.MEDIA.get(sourceAsset.r2_key),
  ]);
  if (!anchorObject) throw new Error("motion_anchor_blob_not_found");
  if (!sourceObject) throw new Error("motion_source_blob_not_found");
  if (anchorObject.size > 10 * 1024 * 1024) throw new Error("motion_anchor_too_large");
  if (sourceObject.size > 40 * 1024 * 1024) throw new Error("motion_source_too_large");

  const anchor: ProviderReferenceImage = {
    assetId: anchorRef.assetId,
    role: "anchor",
    name: anchorRef.name,
    mimeType: anchorAsset.mime_type.split(";")[0],
    bytes: new Uint8Array(await anchorObject.arrayBuffer()),
  };
  const sourceVideo: ProviderVideoInput = {
    assetId: sourceRef.assetId,
    role: "source",
    name: sourceRef.name,
    mimeType: sourceAsset.mime_type.split(";")[0],
    bytes: new Uint8Array(await sourceObject.arrayBuffer()),
    durationSeconds: sourceAsset.duration_seconds ?? sourceRef.durationSeconds,
  };
  return { anchor, sourceVideo };
}

async function runMotionTransfer(env: Bindings, jobId: string, request: GenerationRequest) {
  const provider = new PoyoKlingMotionTransferProvider({ POYO_API_KEY: env.POYO_API_KEY, POYO_BASE_URL: env.POYO_BASE_URL });
  const config = parseMotionVideoGenerationConfig(request.videoGenerationConfig ?? request.preflight.videoGenerationConfig) ?? { ...DEFAULT_MOTION_VIDEO_CONFIG };
  const sourceRef = request.preflight.references.find((reference) => reference.role === "source" && reference.mediaKind === "video");
  const estimatedCredits = estimatedMotionCredits(sourceRef?.durationSeconds ?? 0, config.resolution);
  const startedAt = new Date().toISOString();
  await env.DB.prepare("UPDATE generation_jobs SET status='running',provider_key=?2,started_at=?3 WHERE id=?1")
    .bind(jobId, provider.key, startedAt).run();

  let resultKey: string | null = null;
  let libraryKey: string | null = null;
  try {
    const inputs = await loadInputs(env, request.preflight);
    const output = await provider.generate(request, inputs);
    const actualCredits = typeof output.metadata.actualCredits === "number" ? output.metadata.actualCredits : null;
    const finishedAt = new Date().toISOString();
    const resultId = crypto.randomUUID();
    const resultNodeId = crypto.randomUUID();
    const libraryAssetId = crypto.randomUUID();
    const libraryName = request.prompt.trim().split("\n")[0]?.slice(0, 120) || "Motion Transfer MAJU";
    resultKey = `generation-results/${request.projectId}/${jobId}/${resultId}.mp4`;
    libraryKey = `library/video/${libraryAssetId}.mp4`;

    await env.MEDIA.put(resultKey, output.bytes, { httpMetadata: { contentType: output.mimeType } });
    await env.MEDIA.put(libraryKey, output.bytes, { httpMetadata: { contentType: output.mimeType } });

    const canvasRow = await env.DB.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1")
      .bind(request.projectId).first<{ board_json: string }>();
    const board = canvasRow ? parseCanvasBoard(JSON.parse(canvasRow.board_json)) : null;
    if (!board) throw new Error("canvas_not_saved");
    const source = board.nodes.find((node) => node.id === request.sourceNodeId);
    if (!source) throw new Error("source_node_not_found");

    const node: CanvasNode = {
      id: resultNodeId,
      kind: "result_video",
      x: source.x + 360,
      y: source.y,
      title: "Resultado vídeo",
      text: "",
      composition: source.composition,
      clothes: source.clothes,
      scene: source.scene,
      identity: request.preflight.controls.identity,
      assetId: resultId,
      assetUrl: `/api/generation-results/${resultId}/media`,
      assetMediaKind: "video",
      videoEngine: "kling",
      videoDurationSeconds: output.durationSeconds ?? inputs.sourceVideo.durationSeconds ?? undefined,
      videoGenerationConfig: config,
      estimatedCredits,
      actualCredits,
      runId: jobId,
      runStatus: "completed",
      progress: 100,
      stage: "Concluído",
    };
    const next: CanvasBoard = {
      ...board,
      nodes: [...board.nodes, node],
      edges: [...board.edges, { id: crypto.randomUUID(), source: request.sourceNodeId, target: resultNodeId, role: "result" }],
    };

    const metadata = {
      ...output.metadata,
      providerKey: provider.key,
      videoGenerationConfig: config,
      estimatedCredits,
      actualCredits,
      outputDurationSeconds: output.durationSeconds,
      sourceDurationSeconds: inputs.sourceVideo.durationSeconds,
    };
    const provenance = provenanceFrom(request, resultId, provider.key, metadata);
    provenance.provider.model = config.model;

    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO generation_results(id,job_id,project_id,source_node_id,result_node_id,r2_key,mime_type,size_bytes,width,height,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,NULL,NULL,?9,?10)",
      ).bind(resultId, jobId, request.projectId, request.sourceNodeId, resultNodeId, resultKey, output.mimeType, output.bytes.byteLength, JSON.stringify(metadata), finishedAt),
      env.DB.prepare(
        "INSERT INTO library_assets(id,name,kind,identity_variant,identity_role,mime_type,size_bytes,r2_key,created_at) VALUES(?1,?2,'video',NULL,NULL,?3,?4,?5,?6)",
      ).bind(libraryAssetId, libraryName, output.mimeType, output.bytes.byteLength, libraryKey, finishedAt),
      env.DB.prepare(
        "INSERT INTO generation_provenance(result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
      ).bind(resultId, JSON.stringify(provenance.request), JSON.stringify(request.preflight), provenance.dna ? JSON.stringify(provenance.dna) : null, JSON.stringify(provenance.references), provenance.provider.key, provenance.provider.model, JSON.stringify(provenance.parameters), provenance.createdAt),
      env.DB.prepare("UPDATE project_canvases SET board_json=?2,version=2,updated_at=?3 WHERE project_id=?1")
        .bind(request.projectId, JSON.stringify(next), finishedAt),
      env.DB.prepare("UPDATE generation_jobs SET status='succeeded',finished_at=?2 WHERE id=?1").bind(jobId, finishedAt),
    ]);
  } catch (error) {
    if (resultKey) await env.MEDIA.delete(resultKey).catch(() => {});
    if (libraryKey) await env.MEDIA.delete(libraryKey).catch(() => {});
    const finishedAt = new Date().toISOString();
    const code = error instanceof Error ? error.message.slice(0, 300) : "motion_transfer_failed";
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1")
      .bind(jobId, code, finishedAt).run();
    throw error;
  }
}

videoGenerationRoutes.post("/video-generation-jobs", async (c) => {
  const body: { preflightId?: unknown; idempotencyKey?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.preflightId !== "string" || typeof body.idempotencyKey !== "string" || !body.idempotencyKey.trim()) {
    return c.json({ error: "invalid_generation_request" }, 400);
  }
  const row = await c.env.DB.prepare("SELECT snapshot_json FROM generation_preflights WHERE id=?1")
    .bind(body.preflightId).first<PreflightRow>();
  if (!row) return c.json({ error: "preflight_not_found" }, 404);

  let preflight: GenerationPreflightSnapshot;
  try { preflight = JSON.parse(row.snapshot_json) as GenerationPreflightSnapshot; }
  catch { return c.json({ error: "invalid_preflight_snapshot" }, 500); }
  if (!preflight.ready) return c.json({ error: "preflight_not_ready", issues: preflight.issues }, 409);
  if (preflight.kind !== "video_replicate") return c.json({ error: "video_kind_not_supported" }, 409);
  const videoGenerationConfig = parseMotionVideoGenerationConfig(preflight.videoGenerationConfig);
  if (!videoGenerationConfig) return c.json({ error: "invalid_video_generation_config" }, 400);

  const existing = await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE project_id=?1 AND idempotency_key=?2")
    .bind(preflight.projectId, body.idempotencyKey).first<JobRow>();
  if (existing) {
    if (existing.preflight_id !== preflight.id) return c.json({ error: "idempotency_key_conflict" }, 409);
    const result = await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(existing.id).first<ResultRow>();
    return c.json({ job: jobDto(existing), result: result ? resultDto(result) : null, reused: true });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const request: GenerationRequest = {
    version: 1,
    projectId: preflight.projectId,
    preflightId: preflight.id,
    sourceNodeId: preflight.sourceNodeId,
    kind: preflight.kind,
    prompt: preflight.prompt,
    preflight,
    videoGenerationConfig,
  };
  await c.env.DB.prepare(
    "INSERT INTO generation_jobs(id,project_id,preflight_id,source_node_id,kind,status,idempotency_key,request_json,created_at) VALUES(?1,?2,?3,?4,?5,'queued',?6,?7,?8)",
  ).bind(id, preflight.projectId, preflight.id, preflight.sourceNodeId, preflight.kind, body.idempotencyKey, JSON.stringify(request), now).run();

  try { await runMotionTransfer(c.env, id, request); } catch {}
  const job = await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE id=?1").bind(id).first<JobRow>();
  const result = await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(id).first<ResultRow>();
  return c.json({ job: jobDto(job!), result: result ? resultDto(result) : null, reused: false }, job?.status === "succeeded" ? 201 : 500);
});
