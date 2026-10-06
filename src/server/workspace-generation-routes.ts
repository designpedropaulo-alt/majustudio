import { Hono } from "hono";
import type { DnaAuthorityGroup } from "../shared/dna";
import type { GenerationPreflightSnapshot, GenerationReferenceSnapshot } from "../shared/generation";
import type { GenerationJobStatus } from "../shared/generation-execution";
import { DEFAULT_IMAGE_GENERATION_CONFIG, type ImageGenerationConfig } from "../shared/image-generation-config";
import { normalizeWorkspaceSnapshot, type WorkspaceGenerationNode, type WorkspaceResultNode, type WorkspaceSnapshot } from "../shared/workspace";
import { generateWorkspaceImage, type WorkspaceImageReference } from "./workspace-image-provider";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  POYO_API_KEY?: string;
  POYO_BASE_URL?: string;
  ENABLE_PAID_IMAGE_PROVIDER?: string;
};

type WorkspaceRow = { snapshot_json: string };
type JobRow = {
  id: string;
  project_id: string;
  preflight_id: string;
  source_node_id: string;
  kind: "image";
  status: GenerationJobStatus;
  provider_key: string | null;
  error_code: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  cancel_requested: number;
};
type ResultRow = {
  id: string;
  job_id: string;
  project_id: string;
  source_node_id: string;
  result_node_id: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  created_at: string;
};
type LibraryRow = {
  id: string;
  name: string;
  r2_key: string;
  mime_type: string;
  size_bytes: number;
};
type DnaRow = {
  traits_json: string;
  rules_json: string;
  identity_board_asset_id: string | null;
};
type AuthorityRow = {
  group_key: DnaAuthorityGroup;
  asset_id: string;
};

export const workspaceGenerationRoutes = new Hono<{ Bindings: Bindings }>();

function jobDto(row: JobRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceNodeId: row.source_node_id,
    status: row.status,
    providerKey: row.provider_key,
    errorCode: row.error_code,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

function resultDto(row: ResultRow & { library_asset_id?: string | null }) {
  return {
    id: row.id,
    jobId: row.job_id,
    projectId: row.project_id,
    sourceNodeId: row.source_node_id,
    resultNodeId: row.result_node_id,
    libraryAssetId: row.library_asset_id ?? null,
    mimeType: row.mime_type,
    mediaKind: "image" as const,
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
    url: `/api/generation-results/${row.id}/media`,
  };
}

async function loadWorkspace(db: D1Database, projectId: string) {
  const row = await db.prepare(
    "SELECT snapshot_json FROM project_workspaces WHERE project_id=?1",
  ).bind(projectId).first<WorkspaceRow>();
  if (!row) return null;
  try {
    return normalizeWorkspaceSnapshot(JSON.parse(row.snapshot_json));
  } catch {
    return null;
  }
}

async function saveWorkspace(db: D1Database, projectId: string, snapshot: WorkspaceSnapshot) {
  const now = new Date().toISOString();
  await db.prepare(
    `UPDATE project_workspaces
     SET snapshot_json=?1,updated_at=?2
     WHERE project_id=?3`,
  ).bind(JSON.stringify(snapshot), now, projectId).run();
}

async function loadLibraryAsset(db: D1Database, assetId: string) {
  return db.prepare(
    "SELECT id,name,r2_key,mime_type,size_bytes FROM library_assets WHERE id=?1",
  ).bind(assetId).first<LibraryRow>();
}

async function providerReference(env: Bindings, asset: LibraryRow, role: string): Promise<WorkspaceImageReference> {
  const object = await env.MEDIA.get(asset.r2_key);
  if (!object) throw new Error("generation_reference_blob_not_found");
  if (object.size > 10 * 1024 * 1024) throw new Error("generation_reference_too_large");
  return {
    assetId: asset.id,
    name: asset.name,
    role,
    mimeType: asset.mime_type.split(";")[0],
    bytes: new Uint8Array(await object.arrayBuffer()),
  };
}

async function buildInputs(env: Bindings, projectId: string, snapshot: WorkspaceSnapshot, sourceNodeId: string) {
  const incoming = snapshot.edges.filter((edge) => edge.target === sourceNodeId);
  const references: GenerationReferenceSnapshot[] = [];
  const providerReferences: WorkspaceImageReference[] = [];
  const seen = new Set<string>();

  for (const edge of incoming.filter((item) => item.role === "reference")) {
    const node = snapshot.nodes.find((item) => item.id === edge.source && item.type === "asset");
    if (!node || node.type !== "asset" || node.mediaKind !== "image" || seen.has(node.assetId)) continue;
    const asset = await loadLibraryAsset(env.DB, node.assetId);
    if (!asset) throw new Error("generation_reference_not_found");
    seen.add(asset.id);
    references.push({
      sourceId: node.id,
      sourceKind: "workspace_asset",
      role: "reference",
      assetId: asset.id,
      text: null,
      name: asset.name,
      mediaKind: "image",
      mimeType: asset.mime_type,
      sizeBytes: asset.size_bytes,
      durationSeconds: null,
    });
    providerReferences.push(await providerReference(env, asset, "reference"));
  }

  const dnaEdge = incoming.find((item) => item.role === "identity");
  const dnaNode = dnaEdge
    ? snapshot.nodes.find((item) => item.id === dnaEdge.source && item.type === "dna")
    : null;

  let dna: GenerationPreflightSnapshot["dna"] = null;
  let identityPrompt = "";
  if (dnaNode?.type === "dna") {
    const row = await env.DB.prepare(
      "SELECT traits_json,rules_json,identity_board_asset_id FROM dna_profiles WHERE id='maju'",
    ).first<DnaRow>();
    if (!row) throw new Error("maju_dna_not_found");

    const authorities = (await env.DB.prepare(
      `SELECT group_key,asset_id
       FROM dna_authority_assets
       WHERE profile_id='maju'
       ORDER BY
         CASE group_key WHEN 'face_close' THEN 0 WHEN 'expression_angle' THEN 1 WHEN 'full_body' THEN 2 ELSE 3 END,
         sort_order ASC`,
    ).all<AuthorityRow>()).results ?? [];

    const authorityIds = {
      faceClose: authorities.filter((item) => item.group_key === "face_close").map((item) => item.asset_id),
      expressionAngle: authorities.filter((item) => item.group_key === "expression_angle").map((item) => item.asset_id),
      fullBody: authorities.filter((item) => item.group_key === "full_body").map((item) => item.asset_id),
      back: authorities.filter((item) => item.group_key === "back").map((item) => item.asset_id),
    };

    const traits = JSON.parse(row.traits_json) as unknown;
    const rules = JSON.parse(row.rules_json) as string[];
    dna = {
      profileId: "maju",
      traits,
      rules,
      identityBoardAssetId: row.identity_board_asset_id,
      authorityAssetIds: authorityIds,
    };

    const identityIds = [
      row.identity_board_asset_id,
      ...authorityIds.faceClose.slice(0, 3),
      ...authorityIds.expressionAngle.slice(0, 2),
      ...authorityIds.fullBody.slice(0, 1),
      ...authorityIds.back.slice(0, 1),
    ].filter((value): value is string => Boolean(value));

    for (const assetId of identityIds) {
      if (seen.has(assetId)) continue;
      const asset = await loadLibraryAsset(env.DB, assetId);
      if (!asset) continue;
      seen.add(asset.id);
      references.push({
        sourceId: dnaNode.id,
        sourceKind: "maju_dna",
        role: "identity",
        assetId: asset.id,
        text: null,
        name: asset.name,
        mediaKind: "image",
        mimeType: asset.mime_type,
        sizeBytes: asset.size_bytes,
        durationSeconds: null,
      });
      providerReferences.push(await providerReference(env, asset, "identity"));
    }

    identityPrompt = [
      "",
      "MAJU CANONICAL IDENTITY — highest identity authority.",
      `Canonical traits: ${JSON.stringify(traits)}`,
      `Fixed identity rules: ${rules.join(" | ")}`,
      "Preserve MAJU identity naturally. Do not invent tattoos, jewelry or body changes.",
    ].join("\n");
  }

  return { references, providerReferences, dna, identityPrompt };
}

function imageConfig(snapshot: WorkspaceSnapshot): ImageGenerationConfig {
  return {
    ...DEFAULT_IMAGE_GENERATION_CONFIG,
    resolution: snapshot.settings.resolution,
    aspectRatio: snapshot.settings.ratio,
  };
}

async function patchGenerationNode(
  db: D1Database,
  projectId: string,
  sourceNodeId: string,
  patch: Partial<Pick<WorkspaceGenerationNode, "status" | "jobIds" | "errorCode">>,
) {
  const snapshot = await loadWorkspace(db, projectId);
  if (!snapshot) return;
  snapshot.nodes = snapshot.nodes.map((node) => (
    node.id === sourceNodeId && node.type === "generation"
      ? { ...node, ...patch }
      : node
  ));
  await saveWorkspace(db, projectId, snapshot);
}

async function appendResultNode(
  db: D1Database,
  projectId: string,
  sourceNodeId: string,
  result: WorkspaceResultNode,
) {
  const snapshot = await loadWorkspace(db, projectId);
  if (!snapshot) return;
  if (!snapshot.nodes.some((node) => node.id === result.id)) snapshot.nodes.push(result);
  if (!snapshot.edges.some((edge) => edge.source === sourceNodeId && edge.target === result.id && edge.role === "result")) {
    snapshot.edges.push({
      id: crypto.randomUUID(),
      source: sourceNodeId,
      target: result.id,
      role: "result",
    });
  }
  await saveWorkspace(db, projectId, snapshot);
}

async function runJob(
  env: Bindings,
  jobId: string,
  preflight: GenerationPreflightSnapshot,
  config: ImageGenerationConfig,
  providerReferences: WorkspaceImageReference[],
) {
  const startedAt = new Date().toISOString();
  const current = await env.DB.prepare(
    "SELECT cancel_requested FROM generation_jobs WHERE id=?1",
  ).bind(jobId).first<{ cancel_requested: number }>();
  if (current?.cancel_requested === 1) {
    await env.DB.prepare(
      "UPDATE generation_jobs SET status='failed',error_code='generation_cancelled',finished_at=?2 WHERE id=?1",
    ).bind(jobId, startedAt).run();
    return;
  }

  await env.DB.prepare(
    "UPDATE generation_jobs SET status='running',provider_key='poyo-gpt-image-2.5',started_at=?2 WHERE id=?1",
  ).bind(jobId, startedAt).run();
  await patchGenerationNode(env.DB, preflight.projectId, preflight.sourceNodeId, { status: "running" });

  let r2Key: string | null = null;
  try {
    const prompt = preflight.prompt;
    const output = await generateWorkspaceImage(env, prompt, config, providerReferences);
    const resultId = crypto.randomUUID();
    const resultNodeId = crypto.randomUUID();
    const libraryAssetId = crypto.randomUUID();
    const finishedAt = new Date().toISOString();
    const name = preflight.prompt.trim().replace(/\s+/g, " ").slice(0, 120) || "Imagem gerada";
    r2Key = `generation-results/${preflight.projectId}/${jobId}/${resultId}.png`;

    await env.MEDIA.put(r2Key, output.bytes, { httpMetadata: { contentType: output.mimeType } });

    const metadata = {
      ...output.metadata,
      providerKey: "poyo-gpt-image-2.5",
      imageGenerationConfig: config,
    };

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO generation_results(
          id,job_id,project_id,source_node_id,result_node_id,r2_key,mime_type,size_bytes,width,height,metadata_json,created_at
        ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`,
      ).bind(
        resultId, jobId, preflight.projectId, preflight.sourceNodeId, resultNodeId,
        r2Key, output.mimeType, output.bytes.byteLength, output.width, output.height,
        JSON.stringify(metadata), finishedAt,
      ),
      env.DB.prepare(
        `INSERT INTO library_assets(
          id,name,kind,identity_variant,identity_role,mime_type,size_bytes,duration_seconds,r2_key,created_at,favorite,source_type,source_ref
        ) VALUES(?1,?2,'generated_image',NULL,NULL,?3,?4,NULL,?5,?6,0,'generated',?7)`,
      ).bind(libraryAssetId, name, output.mimeType, output.bytes.byteLength, r2Key, finishedAt, resultId),
      env.DB.prepare(
        `INSERT INTO generation_provenance(
          result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at
        ) VALUES(?1,?2,?3,?4,?5,'poyo-gpt-image-2.5',?6,?7,?8)`,
      ).bind(
        resultId,
        JSON.stringify({ version: 1, projectId: preflight.projectId, sourceNodeId: preflight.sourceNodeId, kind: "image", prompt: preflight.prompt }),
        JSON.stringify(preflight),
        preflight.dna ? JSON.stringify(preflight.dna) : null,
        JSON.stringify(preflight.references),
        typeof output.metadata.providerModel === "string" ? output.metadata.providerModel : config.model,
        JSON.stringify(config),
        finishedAt,
      ),
      env.DB.prepare(
        "INSERT INTO generation_result_lineage(child_result_id,parent_result_id,relation,created_at) VALUES(?1,NULL,'generated',?2)",
      ).bind(resultId, finishedAt),
      env.DB.prepare(
        "UPDATE generation_jobs SET status='succeeded',finished_at=?2 WHERE id=?1",
      ).bind(jobId, finishedAt),
    ]);

    const sourceSnapshot = await loadWorkspace(env.DB, preflight.projectId);
    const sourceNode = sourceSnapshot?.nodes.find((node) => node.id === preflight.sourceNodeId && node.type === "generation");
    const resultIndex = sourceSnapshot?.nodes.filter((node) => node.type === "result" && node.jobId && sourceNode?.jobIds.includes(node.jobId)).length ?? 0;
    const resultNode: WorkspaceResultNode = {
      id: resultNodeId,
      type: "result",
      x: (sourceNode?.x ?? 160) + 280 + resultIndex * 34,
      y: (sourceNode?.y ?? 120) + resultIndex * 36,
      resultId,
      libraryAssetId,
      name,
      mediaKind: "image",
      jobId,
    };
    await appendResultNode(env.DB, preflight.projectId, preflight.sourceNodeId, resultNode);
  } catch (error) {
    if (r2Key) await env.MEDIA.delete(r2Key).catch(() => undefined);
    const finishedAt = new Date().toISOString();
    const code = error instanceof Error ? error.message.slice(0, 300) : "generation_failed";
    await env.DB.prepare(
      "UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1",
    ).bind(jobId, code, finishedAt).run();
  }
}

async function runBatch(
  env: Bindings,
  jobs: Array<{ jobId: string; preflight: GenerationPreflightSnapshot; config: ImageGenerationConfig; providerReferences: WorkspaceImageReference[] }>,
) {
  for (const job of jobs) {
    await runJob(env, job.jobId, job.preflight, job.config, job.providerReferences);
  }

  const source = jobs[0]?.preflight;
  if (!source) return;
  const rows = await env.DB.prepare(
    "SELECT status,error_code FROM generation_jobs WHERE project_id=?1 AND source_node_id=?2 ORDER BY created_at ASC",
  ).bind(source.projectId, source.sourceNodeId).all<{ status: GenerationJobStatus; error_code: string | null }>();
  const statuses = rows.results ?? [];
  const failed = statuses.find((row) => row.status === "failed");
  await patchGenerationNode(env.DB, source.projectId, source.sourceNodeId, {
    status: failed ? "failed" : "succeeded",
    errorCode: failed?.error_code ?? null,
  });
}

workspaceGenerationRoutes.post("/projects/:id/workspace-generations", async (c) => {
  const projectId = c.req.param("id");
  const body: { sourceNodeId?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.sourceNodeId !== "string" || !body.sourceNodeId.trim()) {
    return c.json({ error: "source_node_id_required" }, 400);
  }
  if (c.env.ENABLE_PAID_IMAGE_PROVIDER !== "true" || !c.env.POYO_API_KEY?.trim()) {
    return c.json({ error: "image_provider_not_ready" }, 503);
  }

  const snapshot = await loadWorkspace(c.env.DB, projectId);
  if (!snapshot) return c.json({ error: "workspace_not_found" }, 404);
  if (snapshot.settings.mode !== "image") return c.json({ error: "video_generation_not_ready" }, 409);

  const sourceNode = snapshot.nodes.find(
    (node): node is WorkspaceGenerationNode => node.id === body.sourceNodeId && node.type === "generation",
  );
  if (!sourceNode) return c.json({ error: "generation_node_not_found" }, 404);
  if (!sourceNode.prompt.trim()) return c.json({ error: "prompt_required" }, 400);
  if (sourceNode.jobIds.length) return c.json({ error: "generation_node_already_started" }, 409);

  const { references, providerReferences, dna, identityPrompt } = await buildInputs(c.env, projectId, snapshot, sourceNode.id);
  const config = imageConfig(snapshot);
  const prompt = `${sourceNode.prompt.trim()}${identityPrompt}`;
  const preflightId = crypto.randomUUID();
  const now = new Date().toISOString();
  const preflight: GenerationPreflightSnapshot = {
    version: 1,
    id: preflightId,
    projectId,
    sourceNodeId: sourceNode.id,
    kind: "image",
    prompt,
    controls: {
      composition: references.some((item) => item.role === "reference") ? "preserve" : "free",
      clothes: "free",
      scene: references.some((item) => item.role === "reference") ? "preserve" : "free",
      identity: dna ? "maju" : "free",
    },
    imageGenerationConfig: config,
    references,
    dna,
    ready: true,
    issues: [],
    provider: null,
    createdAt: now,
  };

  const jobs: Array<{ jobId: string; preflight: GenerationPreflightSnapshot; config: ImageGenerationConfig; providerReferences: WorkspaceImageReference[] }> = [];
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO generation_preflights(id,project_id,source_node_id,kind,ready,snapshot_json,created_at) VALUES(?1,?2,?3,'image',1,?4,?5)",
    ).bind(preflightId, projectId, sourceNode.id, JSON.stringify(preflight), now),
  ];

  for (let index = 0; index < snapshot.settings.quantity; index += 1) {
    const jobId = crypto.randomUUID();
    const idempotencyKey = `workspace:${sourceNode.id}:${index}`;
    const request = {
      version: 1,
      projectId,
      preflightId,
      sourceNodeId: sourceNode.id,
      kind: "image",
      prompt,
      preflight,
      imageGenerationConfig: config,
    };
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO generation_jobs(
          id,project_id,preflight_id,source_node_id,kind,status,idempotency_key,request_json,provider_key,error_code,created_at
        ) VALUES(?1,?2,?3,?4,'image','queued',?5,?6,NULL,NULL,?7)`,
      ).bind(jobId, projectId, preflightId, sourceNode.id, idempotencyKey, JSON.stringify(request), now),
    );
    jobs.push({ jobId, preflight, config, providerReferences });
  }

  await c.env.DB.batch(statements);
  await patchGenerationNode(c.env.DB, projectId, sourceNode.id, {
    status: "queued",
    jobIds: jobs.map((job) => job.jobId),
    errorCode: null,
  });

  c.executionCtx.waitUntil(runBatch(c.env, jobs));
  return c.json({
    sourceNodeId: sourceNode.id,
    jobs: jobs.map((job) => ({ id: job.jobId, status: "queued" as const })),
  }, 202);
});

workspaceGenerationRoutes.get("/generation-jobs/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT id,project_id,preflight_id,source_node_id,kind,status,provider_key,error_code,created_at,started_at,finished_at,cancel_requested
     FROM generation_jobs WHERE id=?1`,
  ).bind(c.req.param("id")).first<JobRow>();
  if (!row) return c.json({ error: "job_not_found" }, 404);

  const result = await c.env.DB.prepare(
    `SELECT r.id,r.job_id,r.project_id,r.source_node_id,r.result_node_id,r.mime_type,r.size_bytes,r.width,r.height,r.created_at,
            la.id AS library_asset_id
     FROM generation_results r
     LEFT JOIN library_assets la ON la.source_type='generated' AND la.source_ref=r.id
     WHERE r.job_id=?1`,
  ).bind(row.id).first<ResultRow & { library_asset_id: string | null }>();

  return c.json({ job: jobDto(row), result: result ? resultDto(result) : null });
});

workspaceGenerationRoutes.get("/generation-results/:id/media", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT r2_key,mime_type FROM generation_results WHERE id=?1",
  ).bind(c.req.param("id")).first<{ r2_key: string; mime_type: string }>();
  if (!row) return c.json({ error: "result_not_found" }, 404);
  const object = await c.env.MEDIA.get(row.r2_key);
  if (!object) return c.json({ error: "result_blob_not_found" }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("content-type")) headers.set("content-type", row.mime_type);
  headers.set("cache-control", "private, max-age=31536000, immutable");
  return new Response(object.body, { headers });
});
