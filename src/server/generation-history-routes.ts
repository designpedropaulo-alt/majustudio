import { Hono } from "hono";
import type { GenerationHistoryEntry, GenerationHistoryResponse } from "../shared/generation-history";
import type { GenerationKind } from "../shared/generation";
import type { GenerationJobStatus } from "../shared/generation-execution";

type Bindings = { DB: D1Database };

type HistoryRow = {
  id: string;
  kind: GenerationKind;
  status: GenerationJobStatus;
  provider_key: string | null;
  error_code: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  result_id: string | null;
  result_mime_type: string | null;
  result_metadata_json: string | null;
};

type ResultMetadata = {
  estimatedCredits?: unknown;
  actualCredits?: unknown;
  providerModel?: unknown;
};

function numberOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function metadataFrom(raw: string | null): ResultMetadata {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as ResultMetadata;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export const generationHistoryRoutes = new Hono<{ Bindings: Bindings }>();

generationHistoryRoutes.get("/projects/:projectId/generation-history/:sourceNodeId", async (c) => {
  const projectId = c.req.param("projectId");
  const sourceNodeId = c.req.param("sourceNodeId");
  const rows = await c.env.DB.prepare(
    `SELECT
       j.id,
       j.kind,
       j.status,
       j.provider_key,
       j.error_code,
       j.created_at,
       j.started_at,
       j.finished_at,
       r.id AS result_id,
       r.mime_type AS result_mime_type,
       r.metadata_json AS result_metadata_json
     FROM generation_jobs j
     LEFT JOIN generation_results r ON r.job_id = j.id
     WHERE j.project_id = ?1 AND j.source_node_id = ?2
     ORDER BY j.created_at DESC
     LIMIT 12`,
  ).bind(projectId, sourceNodeId).all<HistoryRow>();

  const entries: GenerationHistoryEntry[] = (rows.results ?? []).map((row) => {
    const metadata = metadataFrom(row.result_metadata_json);
    return {
      jobId: row.id,
      kind: row.kind,
      status: row.status,
      providerKey: row.provider_key,
      providerModel: typeof metadata.providerModel === "string" ? metadata.providerModel : null,
      errorCode: row.error_code,
      createdAt: row.created_at,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      resultId: row.result_id,
      resultUrl: row.result_id ? `/api/generation-results/${row.result_id}/media` : null,
      mimeType: row.result_mime_type,
      estimatedCredits: numberOrNull(metadata.estimatedCredits),
      actualCredits: numberOrNull(metadata.actualCredits),
    };
  });

  const response: GenerationHistoryResponse = { entries };
  return c.json(response);
});
