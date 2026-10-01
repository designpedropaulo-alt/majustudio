import { Hono } from "hono";

type Bindings = { DB: D1Database };

type ResultRow = {
  id: string;
  project_id: string;
  project_name: string;
  job_id: string;
  source_node_id: string;
  result_node_id: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  metadata_json: string;
  created_at: string;
  favorite: number;
  provider_key: string | null;
  status: string;
  parent_result_id: string | null;
  relation: string | null;
};

type ProvenanceRow = {
  result_id: string;
  request_json: string;
  preflight_json: string;
  dna_json: string | null;
  references_json: string;
  provider_key: string;
  provider_model: string | null;
  parameters_json: string;
  created_at: string;
};

export const resultsRoutes = new Hono<{ Bindings: Bindings }>();

function jsonOrNull(raw: string | null) {
  if (!raw) return null;
  try { return JSON.parse(raw) as unknown; } catch { return null; }
}

function dto(row: ResultRow) {
  const metadata = jsonOrNull(row.metadata_json) as Record<string, unknown> | null;
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    jobId: row.job_id,
    sourceNodeId: row.source_node_id,
    resultNodeId: row.result_node_id,
    mimeType: row.mime_type,
    mediaKind: row.mime_type.startsWith("video/") ? "video" : "image",
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
    favorite: row.favorite === 1,
    providerKey: row.provider_key,
    providerModel: typeof metadata?.providerModel === "string" ? metadata.providerModel : null,
    estimatedCredits: typeof metadata?.estimatedCredits === "number" ? metadata.estimatedCredits : null,
    actualCredits: typeof metadata?.actualCredits === "number" ? metadata.actualCredits : null,
    status: row.status,
    parentResultId: row.parent_result_id,
    relation: row.relation ?? "generated",
    url: `/api/generation-results/${row.id}/media`,
  };
}

resultsRoutes.get("/results", async (c) => {
  const projectId = c.req.query("projectId")?.trim();
  const favorites = c.req.query("favorites") === "1";
  const values: Array<string | number> = [];
  const clauses: string[] = [];
  if (projectId) { values.push(projectId); clauses.push(`r.project_id=?${values.length}`); }
  if (favorites) clauses.push("r.favorite=1");
  let where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await c.env.DB.prepare(
    `SELECT r.id,r.project_id,p.name AS project_name,r.job_id,r.source_node_id,r.result_node_id,
            r.mime_type,r.size_bytes,r.width,r.height,r.metadata_json,r.created_at,r.favorite,
            j.provider_key,j.status,l.parent_result_id,l.relation
     FROM generation_results r
     JOIN projects p ON p.id=r.project_id
     JOIN generation_jobs j ON j.id=r.job_id
     LEFT JOIN generation_result_lineage l ON l.child_result_id=r.id
     ${where}
     ORDER BY r.favorite DESC,r.created_at DESC
     LIMIT 120`
  ).bind(...values).all<ResultRow>();
  return c.json({ results: (rows.results ?? []).map(dto) });
});

resultsRoutes.get("/results/:id/provenance", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at
     FROM generation_provenance WHERE result_id=?1`
  ).bind(c.req.param("id")).first<ProvenanceRow>();
  if (!row) return c.json({ error: "provenance_not_found" }, 404);
  return c.json({
    provenance: {
      resultId: row.result_id,
      request: jsonOrNull(row.request_json),
      preflight: jsonOrNull(row.preflight_json),
      dna: jsonOrNull(row.dna_json),
      references: jsonOrNull(row.references_json),
      provider: { key: row.provider_key, model: row.provider_model },
      parameters: jsonOrNull(row.parameters_json),
      createdAt: row.created_at,
    },
  });
});

resultsRoutes.patch("/results/:id/favorite", async (c) => {
  const body: { favorite?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.favorite !== "boolean") return c.json({ error: "invalid_favorite" }, 400);
  const result = await c.env.DB.prepare("UPDATE generation_results SET favorite=?1 WHERE id=?2")
    .bind(body.favorite ? 1 : 0, c.req.param("id"))
    .run();
  if (!result.meta.changes) return c.json({ error: "result_not_found" }, 404);
  return c.json({ ok: true, favorite: body.favorite });
});
