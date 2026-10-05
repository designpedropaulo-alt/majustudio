import { Hono } from "hono";
import { normalizeProjectName } from "../shared/projects";
import {
  DEFAULT_DNA_RULES,
  DEFAULT_DNA_TRAITS,
  DNA_AUTHORITY_GROUPS,
  EMPTY_DNA_AUTHORITY_IDS,
  normalizeDnaAuthorityIds,
  normalizeDnaRules,
  normalizeDnaTraits,
  normalizeIdentityBoardId,
  type DnaAuthorityGroup,
  type DnaAuthorityIds,
} from "../shared/dna";
import { drainStorageCleanupQueue, queueStorageCleanup } from "./storage-cleanup";

type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
};

type ProjectRow = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type LibraryRow = {
  id: string;
  name: string;
  kind: "generated_image" | "video" | "identity" | "prepared";
  identity_variant: "face" | "half_body" | "full_body" | "back" | "identity_board" | null;
  identity_role: "face_close" | "expression_angle" | "full_body" | "back" | "identity_board" | null;
  mime_type: string;
  size_bytes: number;
  r2_key: string;
  created_at: string;
  favorite: number;
  source_type: "upload" | "generated" | "prepared" | "identity" | "unknown";
  source_ref: string | null;
};

type DnaRow = {
  id: "maju";
  name: "MAJU";
  identity_board_asset_id: string | null;
  traits_json: string;
  rules_json: string;
  updated_at: string;
};

type DnaAuthorityRow = LibraryRow & {
  group_key: DnaAuthorityGroup;
  sort_order: number;
};

type DnaHistoryRow = {
  id: string;
  created_at: string;
};

type R2KeyRow = { r2_key: string };

const app = new Hono<{ Bindings: Bindings }>();

function toProject(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toLibraryAsset(row: LibraryRow) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    identityVariant: row.identity_variant,
    identityRole: row.identity_role,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
    url: `/api/library/${row.id}/content`,
    favorite: row.favorite === 1,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
  };
}

async function getDnaRow(db: D1Database) {
  return db.prepare(
    `SELECT id, name, identity_board_asset_id, traits_json, rules_json, updated_at
     FROM dna_profiles
     WHERE id = 'maju'`
  ).first<DnaRow>();
}

async function getAuthorityAsset(db: D1Database, id: string | null) {
  if (!id) return null;
  const row = await db.prepare(
    `SELECT id, name, kind, identity_variant, identity_role, mime_type, size_bytes, r2_key, created_at, favorite, source_type, source_ref
     FROM library_assets
     WHERE id = ?1`
  ).bind(id).first<LibraryRow>();
  return row ? toLibraryAsset(row) : null;
}

async function getDnaAuthorities(db: D1Database) {
  const authorities = {
    face_close: [],
    expression_angle: [],
    full_body: [],
    back: [],
  } as Record<DnaAuthorityGroup, ReturnType<typeof toLibraryAsset>[]>;

  const result = await db.prepare(
    `SELECT daa.group_key, daa.sort_order,
            la.id, la.name, la.kind, la.identity_variant, la.identity_role, la.mime_type, la.size_bytes, la.r2_key, la.created_at,
            la.favorite, la.source_type, la.source_ref
     FROM dna_authority_assets daa
     JOIN library_assets la ON la.id = daa.asset_id
     WHERE daa.profile_id = 'maju'
     ORDER BY daa.group_key ASC, daa.sort_order ASC, daa.created_at ASC`
  ).all<DnaAuthorityRow>();

  for (const row of result.results ?? []) {
    if (!DNA_AUTHORITY_GROUPS.includes(row.group_key)) continue;
    authorities[row.group_key].push(toLibraryAsset(row));
  }
  return authorities;
}

async function toDnaProfile(db: D1Database, row: DnaRow) {
  const parsedTraits = normalizeDnaTraits(JSON.parse(row.traits_json)) ?? DEFAULT_DNA_TRAITS;
  const parsedRules = normalizeDnaRules(JSON.parse(row.rules_json)) ?? DEFAULT_DNA_RULES;

  return {
    id: row.id,
    name: row.name,
    traits: parsedTraits,
    rules: parsedRules,
    authorities: await getDnaAuthorities(db),
    identityBoard: await getAuthorityAsset(db, row.identity_board_asset_id),
    updatedAt: row.updated_at,
  };
}

app.get("/api/health", (c) =>
  c.json({ ok: true, service: "majustudio" })
);

app.get("/api/health/infra", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  await c.env.MEDIA.head("__majustudio_healthcheck__");

  return c.json({
    ok: row?.ok === 1,
    service: "majustudio",
    d1: row?.ok === 1,
    r2: true,
  });
});

app.get("/api/projects", async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT id, name, created_at, updated_at
     FROM projects
     ORDER BY updated_at DESC`
  ).all<ProjectRow>();

  return c.json({ projects: (result.results ?? []).map(toProject) });
});

app.get("/api/projects/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT id, name, created_at, updated_at
     FROM projects
     WHERE id = ?1`
  )
    .bind(c.req.param("id"))
    .first<ProjectRow>();

  if (!row) return c.json({ error: "project_not_found" }, 404);
  return c.json({ project: toProject(row) });
});

app.post("/api/projects", async (c) => {
  const body: { name?: unknown } = await c.req.json<{ name?: unknown }>().catch(() => ({}));
  const name = normalizeProjectName(body.name);

  if (!name) return c.json({ error: "invalid_project_name" }, 400);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO projects (id, name, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4)`
  )
    .bind(id, name, now, now)
    .run();

  return c.json({
    project: { id, name, createdAt: now, updatedAt: now },
  }, 201);
});

app.patch("/api/projects/:id", async (c) => {
  const body: { name?: unknown } = await c.req.json<{ name?: unknown }>().catch(() => ({}));
  const name = normalizeProjectName(body.name);

  if (!name) return c.json({ error: "invalid_project_name" }, 400);

  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    `UPDATE projects
     SET name = ?1, updated_at = ?2
     WHERE id = ?3`
  )
    .bind(name, now, c.req.param("id"))
    .run();

  if (!result.meta.changes) return c.json({ error: "project_not_found" }, 404);
  return c.json({ ok: true, name, updatedAt: now });
});

app.delete("/api/projects/:id", async (c) => {
  const projectId = c.req.param("id");
  const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id = ?1").bind(projectId).first<{ id: string }>();
  if (!project) return c.json({ error: "project_not_found" }, 404);

  const assets = await c.env.DB.prepare(
    "SELECT r2_key FROM canvas_input_assets WHERE project_id = ?1"
  ).bind(projectId).all<R2KeyRow>();
  const now = new Date().toISOString();
  const statements = (assets.results ?? []).map((asset) => queueStorageCleanup(c.env.DB, asset.r2_key, now));
  statements.push(c.env.DB.prepare("DELETE FROM projects WHERE id = ?1").bind(projectId));

  await c.env.DB.batch(statements);
  await drainStorageCleanupQueue(c.env);
  return c.json({ ok: true, queuedAssetCleanup: assets.results?.length ?? 0 });
});

app.get("/api/dna/maju", async (c) => {
  const row = await getDnaRow(c.env.DB);
  if (!row) return c.json({ error: "dna_profile_not_found" }, 404);
  return c.json({ profile: await toDnaProfile(c.env.DB, row) });
});

app.get("/api/dna/maju/history", async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT id, created_at
     FROM dna_profile_history
     WHERE profile_id = 'maju'
     ORDER BY created_at DESC
     LIMIT 20`
  ).all<DnaHistoryRow>();

  return c.json({
    history: (result.results ?? []).map((entry) => ({ id: entry.id, createdAt: entry.created_at })),
  });
});

app.patch("/api/dna/maju", async (c) => {
  const body: { traits?: unknown; rules?: unknown; authorityIds?: unknown; identityBoardId?: unknown } = await c.req.json().catch(() => ({}));
  const current = await getDnaRow(c.env.DB);
  if (!current) return c.json({ error: "dna_profile_not_found" }, 404);

  const hasTraits = body.traits !== undefined;
  const hasRules = body.rules !== undefined;
  const hasAuthorities = body.authorityIds !== undefined;
  const hasIdentityBoard = body.identityBoardId !== undefined;
  if (!hasTraits && !hasRules && !hasAuthorities && !hasIdentityBoard) return c.json({ error: "empty_dna_update" }, 400);

  const currentProfile = await toDnaProfile(c.env.DB, current);
  const traits = hasTraits ? normalizeDnaTraits(body.traits) : normalizeDnaTraits(JSON.parse(current.traits_json));
  const rules = hasRules ? normalizeDnaRules(body.rules) : normalizeDnaRules(JSON.parse(current.rules_json));
  const authorityIds: DnaAuthorityIds = hasAuthorities
    ? normalizeDnaAuthorityIds(body.authorityIds) ?? structuredClone(EMPTY_DNA_AUTHORITY_IDS)
    : {
        face_close: currentProfile.authorities.face_close.map((asset) => asset.id),
        expression_angle: currentProfile.authorities.expression_angle.map((asset) => asset.id),
        full_body: currentProfile.authorities.full_body.map((asset) => asset.id),
        back: currentProfile.authorities.back.map((asset) => asset.id),
      };
  const identityBoardId = hasIdentityBoard ? normalizeIdentityBoardId(body.identityBoardId) : current.identity_board_asset_id;

  if (!traits) return c.json({ error: "invalid_dna_traits" }, 400);
  if (!rules) return c.json({ error: "invalid_dna_rules" }, 400);
  if (hasAuthorities && !normalizeDnaAuthorityIds(body.authorityIds)) return c.json({ error: "invalid_dna_authorities" }, 400);
  if (hasIdentityBoard && identityBoardId === undefined) return c.json({ error: "invalid_identity_board" }, 400);

  const allowedVariants: Record<DnaAuthorityGroup, Array<LibraryRow["identity_variant"]>> = {
    face_close: ["face"],
    expression_angle: ["face"],
    full_body: ["full_body", "half_body"],
    back: ["back"],
  };

  for (const group of DNA_AUTHORITY_GROUPS) {
    for (const assetId of authorityIds[group]) {
      const asset = await c.env.DB.prepare(
        `SELECT id, identity_variant FROM library_assets WHERE id = ?1 AND kind = 'identity'`
      ).bind(assetId).first<{ id: string; identity_variant: LibraryRow["identity_variant"] }>();
      if (!asset || !allowedVariants[group].includes(asset.identity_variant)) {
        return c.json({ error: "invalid_dna_authority_asset", group, assetId }, 400);
      }
    }
  }

  if (identityBoardId) {
    const board = await c.env.DB.prepare(
      `SELECT id FROM library_assets WHERE id = ?1 AND kind = 'identity' AND identity_variant = 'identity_board'`
    ).bind(identityBoardId).first<{ id: string }>();
    if (!board) return c.json({ error: "invalid_identity_board_asset" }, 400);
  }

  const now = new Date().toISOString();
  const historyId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO dna_profile_history (id, profile_id, snapshot_json, created_at)
       VALUES (?1, 'maju', ?2, ?3)`
    ).bind(historyId, JSON.stringify(currentProfile), now),
    c.env.DB.prepare(
      `UPDATE dna_profiles
       SET identity_board_asset_id = ?1, traits_json = ?2, rules_json = ?3, updated_at = ?4
       WHERE id = 'maju'`
    ).bind(identityBoardId ?? null, JSON.stringify(traits), JSON.stringify(rules), now),
  ];

  if (hasAuthorities) {
    statements.push(c.env.DB.prepare(`DELETE FROM dna_authority_assets WHERE profile_id = 'maju'`));
    for (const group of DNA_AUTHORITY_GROUPS) {
      authorityIds[group].forEach((assetId, index) => {
        statements.push(c.env.DB.prepare(
          `INSERT INTO dna_authority_assets (profile_id, group_key, asset_id, sort_order, created_at)
           VALUES ('maju', ?1, ?2, ?3, ?4)`
        ).bind(group, assetId, index, now));
      });
    }
  }

  await c.env.DB.batch(statements);

  const updated = await getDnaRow(c.env.DB);
  if (!updated) return c.json({ error: "dna_profile_not_found" }, 404);
  return c.json({ profile: await toDnaProfile(c.env.DB, updated) });
});

export default app;
