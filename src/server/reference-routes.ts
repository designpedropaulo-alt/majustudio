import { Hono } from "hono";

type Bindings = { DB: D1Database };
type ProfileRow = { id:string; name:string; handle:string|null; platform:"tiktok"|"instagram"|"youtube"|"other"; category:string; profile_url:string|null; favorite:number; created_at:string; updated_at:string };
type AssetRow = { profile_id:string; id:string; name:string; kind:string; mime_type:string; created_at:string; sort_order:number };

export const referenceRoutes = new Hono<{ Bindings: Bindings }>();

function text(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized && normalized.length <= max ? normalized : null;
}
function platform(value: unknown): ProfileRow["platform"] | null {
  return value === "tiktok" || value === "instagram" || value === "youtube" || value === "other" ? value : null;
}
function normalizeProfileLink(value: unknown) {
  const raw = text(value, 500);
  if (!raw) return null;
  let parsed: URL;
  try { parsed = new URL(raw); } catch { return null; }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "tiktok.com" && host !== "m.tiktok.com") return null;
  const match = parsed.pathname.match(/^\/@([A-Za-z0-9._-]{2,64})\/?$/);
  if (!match) return null;
  const handle = `@${match[1]}`;
  return {
    profileUrl: `https://www.tiktok.com/${handle}`,
    handle,
    name: match[1],
    platform: "tiktok" as const,
  };
}

function profileDto(row: ProfileRow, assets: AssetRow[] = []) {
  return {
    id: row.id, name: row.name, handle: row.handle, platform: row.platform, category: row.category,
    profileUrl: row.profile_url, favorite: row.favorite === 1, createdAt: row.created_at, updatedAt: row.updated_at,
    assets: assets.filter((asset) => asset.profile_id === row.id).map((asset) => ({ id: asset.id, name: asset.name, kind: asset.kind, mimeType: asset.mime_type, createdAt: asset.created_at, url: `/api/library/${asset.id}/content` })),
  };
}

referenceRoutes.get("/references", async (c) => {
  const q = c.req.query("q")?.trim().toLowerCase();
  const category = c.req.query("category")?.trim();
  const favorites = c.req.query("favorites") === "1";
  const clauses:string[]=[]; const values:Array<string|number>=[];
  if (q) { values.push(`%${q}%`); clauses.push(`(LOWER(name) LIKE ?${values.length} OR LOWER(COALESCE(handle,'')) LIKE ?${values.length})`); }
  if (category) { values.push(category); clauses.push(`category=?${values.length}`); }
  if (favorites) clauses.push("favorite=1");
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const profiles = (await c.env.DB.prepare(`SELECT id,name,handle,platform,category,profile_url,favorite,created_at,updated_at FROM reference_profiles ${where} ORDER BY favorite DESC,updated_at DESC`).bind(...values).all<ProfileRow>()).results ?? [];
  const assets = (await c.env.DB.prepare(`SELECT rpa.profile_id,la.id,la.name,la.kind,la.mime_type,la.created_at,rpa.sort_order FROM reference_profile_assets rpa JOIN library_assets la ON la.id=rpa.asset_id ORDER BY rpa.profile_id,rpa.sort_order,rpa.created_at`).all<AssetRow>()).results ?? [];
  return c.json({ references: profiles.map((row) => profileDto(row, assets)) });
});

referenceRoutes.post("/references", async (c) => {
  const body:Record<string,unknown> = await c.req.json().catch(() => ({}));

  const linkProfile = normalizeProfileLink(body.profileUrl);
  const autoFromLink = Boolean(linkProfile && body.name === undefined && body.handle === undefined && body.platform === undefined);

  const name = autoFromLink ? linkProfile!.name : text(body.name,100);
  const handle = autoFromLink
    ? linkProfile!.handle
    : body.handle == null || body.handle === "" ? null : text(body.handle,100);
  const p = autoFromLink ? linkProfile!.platform : platform(body.platform);
  const category = text(body.category,60) ?? "lifestyle";
  const profileUrl = autoFromLink
    ? linkProfile!.profileUrl
    : body.profileUrl == null || body.profileUrl === "" ? null : text(body.profileUrl,500);

  if (!name || !p) return c.json({error:"invalid_reference_profile"},400);
  if (p === "tiktok" && profileUrl && !normalizeProfileLink(profileUrl)) {
    return c.json({error:"invalid_tiktok_profile_url"},400);
  }

  const duplicate = profileUrl
    ? await c.env.DB.prepare("SELECT id,name,handle,platform,category,profile_url,favorite,created_at,updated_at FROM reference_profiles WHERE profile_url=?1 LIMIT 1").bind(profileUrl).first<ProfileRow>()
    : null;
  if (duplicate) return c.json({ reference: profileDto(duplicate), duplicate:true },200);

  const id=crypto.randomUUID(), now=new Date().toISOString();
  await c.env.DB.prepare("INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,favorite,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,0,?7,?7)").bind(id,name,handle,p,category,profileUrl,now).run();
  return c.json({ reference:{id,name,handle,platform:p,category,profileUrl,favorite:false,createdAt:now,updatedAt:now,assets:[]} },201);
});

referenceRoutes.patch("/references/:id", async (c) => {
  const body:Record<string,unknown> = await c.req.json().catch(() => ({}));
  const current=await c.env.DB.prepare("SELECT id,name,handle,platform,category,profile_url,favorite,created_at,updated_at FROM reference_profiles WHERE id=?1").bind(c.req.param("id")).first<ProfileRow>();
  if(!current) return c.json({error:"reference_not_found"},404);
  const name=body.name === undefined ? current.name : text(body.name,100);
  const handle=body.handle === undefined ? current.handle : body.handle == null || body.handle === "" ? null : text(body.handle,100);
  const p=body.platform === undefined ? current.platform : platform(body.platform);
  const category=body.category === undefined ? current.category : text(body.category,60);
  const profileUrl=body.profileUrl === undefined ? current.profile_url : body.profileUrl == null || body.profileUrl === "" ? null : text(body.profileUrl,500);
  const favorite=body.favorite === undefined ? current.favorite === 1 : typeof body.favorite === "boolean" ? body.favorite : null;
  if(!name || !p || !category || favorite===null) return c.json({error:"invalid_reference_profile"},400);
  const now=new Date().toISOString();
  await c.env.DB.prepare("UPDATE reference_profiles SET name=?1,handle=?2,platform=?3,category=?4,profile_url=?5,favorite=?6,updated_at=?7 WHERE id=?8").bind(name,handle,p,category,profileUrl,favorite?1:0,now,current.id).run();
  return c.json({ok:true,updatedAt:now});
});

referenceRoutes.delete("/references/:id", async (c) => {
  const result=await c.env.DB.prepare("DELETE FROM reference_profiles WHERE id=?1").bind(c.req.param("id")).run();
  if(!result.meta.changes) return c.json({error:"reference_not_found"},404);
  return c.json({ok:true});
});

referenceRoutes.post("/references/:id/assets", async (c) => {
  const body:{assetId?:unknown}=await c.req.json().catch(() => ({}));
  if(typeof body.assetId!=="string" || !body.assetId) return c.json({error:"asset_id_required"},400);
  const profile=await c.env.DB.prepare("SELECT id FROM reference_profiles WHERE id=?1").bind(c.req.param("id")).first();
  const asset=await c.env.DB.prepare("SELECT id FROM library_assets WHERE id=?1").bind(body.assetId).first();
  if(!profile) return c.json({error:"reference_not_found"},404); if(!asset) return c.json({error:"asset_not_found"},404);
  const count=await c.env.DB.prepare("SELECT COUNT(*) AS n FROM reference_profile_assets WHERE profile_id=?1").bind(c.req.param("id")).first<{n:number}>();
  await c.env.DB.prepare("INSERT OR IGNORE INTO reference_profile_assets(profile_id,asset_id,sort_order,created_at) VALUES(?1,?2,?3,?4)").bind(c.req.param("id"),body.assetId,count?.n ?? 0,new Date().toISOString()).run();
  return c.json({ok:true},201);
});

referenceRoutes.delete("/references/:id/assets/:assetId", async (c) => {
  await c.env.DB.prepare("DELETE FROM reference_profile_assets WHERE profile_id=?1 AND asset_id=?2").bind(c.req.param("id"),c.req.param("assetId")).run();
  return c.json({ok:true});
});
