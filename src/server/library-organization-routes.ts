import { Hono } from "hono";
import { normalizeIdentityRole, normalizeLibraryKind } from "../shared/library";

type Bindings = { DB: D1Database };
type LibraryRow = {
  id: string;
  name: string;
  kind: "generated_image" | "video" | "identity" | "prepared";
  identity_variant: "face" | "half_body" | "full_body" | "back" | "identity_board" | null;
  identity_role: "face_close" | "expression_angle" | "full_body" | "back" | "identity_board" | null;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
  created_at: string;
  favorite: number;
  source_type: "upload" | "generated" | "prepared" | "identity" | "unknown";
  source_ref: string | null;
};

export const libraryOrganizationRoutes = new Hono<{ Bindings: Bindings }>();

function dto(row: LibraryRow) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    identityVariant: row.identity_variant,
    identityRole: row.identity_role,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    url: `/api/library/${row.id}/content`,
    favorite: row.favorite === 1,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
  };
}

libraryOrganizationRoutes.get("/library", async (c) => {
  const kind = normalizeLibraryKind(c.req.query("kind"));
  const identityRole = normalizeIdentityRole(c.req.query("identityRole"));
  const query = c.req.query("q")?.trim();
  const favorites = c.req.query("favorites") === "1";

  let sql = `SELECT id,name,kind,identity_variant,identity_role,mime_type,size_bytes,duration_seconds,created_at,favorite,source_type,source_ref FROM library_assets`;
  const values: Array<string | number> = [];
  const clauses: string[] = [];
  if (kind) { clauses.push(`kind = ?${values.length + 1}`); values.push(kind); }
  if (identityRole) { clauses.push(`identity_role = ?${values.length + 1}`); values.push(identityRole); }
  if (query) { clauses.push(`LOWER(name) LIKE ?${values.length + 1}`); values.push(`%${query.toLowerCase()}%`); }
  if (favorites) clauses.push("favorite = 1");
  if (clauses.length) sql += ` WHERE ${clauses.join(" AND ")}`;
  sql += " ORDER BY favorite DESC, created_at DESC";

  const result = await c.env.DB.prepare(sql).bind(...values).all<LibraryRow>();
  return c.json({ assets: (result.results ?? []).map(dto) });
});

libraryOrganizationRoutes.patch("/library/:id/favorite", async (c) => {
  const body: { favorite?: unknown } = await c.req.json().catch(() => ({}));
  if (typeof body.favorite !== "boolean") return c.json({ error: "invalid_favorite" }, 400);
  const result = await c.env.DB.prepare("UPDATE library_assets SET favorite=?1 WHERE id=?2")
    .bind(body.favorite ? 1 : 0, c.req.param("id"))
    .run();
  if (!result.meta.changes) return c.json({ error: "asset_not_found" }, 404);
  return c.json({ ok: true, favorite: body.favorite });
});
