import { Hono } from "hono";

type Bindings = { DB: D1Database };
type ProfileRow = { id:string; name:string; handle:string|null; platform:"tiktok"|"instagram"|"youtube"|"other"; category:string; profile_url:string|null; avatar_url:string|null; bio:string|null; followers_count:number|null; metadata_status:string; favorite:number; collection:"brasil"|"internacional"; country:string|null; created_at:string; updated_at:string };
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

function decodeHtml(value: string) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function metaContent(html: string, key: string) {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const prop = tag.match(/(?:property|name)=["\']([^"\']+)["\']/i)?.[1];
    if (prop?.toLowerCase() !== key.toLowerCase()) continue;
    const content = tag.match(/content=["\']([^"\']+)["\']/i)?.[1];
    if (content) return decodeHtml(content.trim());
  }
  return null;
}

function parseFollowerCount(value: string | null) {
  if (!value) return null;
  const match = value.match(/([\d.,]+)\s*([KMB]?)/i);
  if (!match) return null;
  const normalized = match[1].includes(",") && !match[1].includes(".") ? match[1].replace(",", ".") : match[1].replace(/,/g, "");
  const base = Number(normalized);
  if (!Number.isFinite(base)) return null;
  const unit = (match[2] || "").toUpperCase();
  const multiplier = unit === "B" ? 1000000000 : unit === "M" ? 1000000 : unit === "K" ? 1000 : 1;
  return Math.round(base * multiplier);
}

async function fetchTikTokMetadata(profileUrl: string, fallbackHandle: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(profileUrl, {
      headers: {
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154 Safari/537.36",
        "accept-language": "pt-BR,pt;q=0.9,en;q=0.8",
        accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    if (!response.ok) return null;
    const html = await response.text();
    if (!html || html.length < 500) return null;
    const rawTitle = metaContent(html, "og:title") ?? metaContent(html, "twitter:title");
    const description = metaContent(html, "og:description") ?? metaContent(html, "description");
    const avatarRaw = metaContent(html, "og:image") ?? metaContent(html, "twitter:image");
    const handleMatch = rawTitle?.match(/@([A-Za-z0-9._-]{2,64})/);
    const handle = handleMatch ? "@" + handleMatch[1] : fallbackHandle;
    let displayName = rawTitle?.replace(/\s*\|\s*TikTok.*$/i, "").replace(/\s*on TikTok.*$/i, "").trim() ?? null;
    if (displayName && displayName.endsWith("(" + handle + ")")) displayName = displayName.slice(0, -(handle.length + 2)).trim();
    const followersRaw = description?.match(/([\d.,]+\s*[KMB]?)\s+(?:Followers|Seguidores)/i)?.[1] ?? null;
    return {
      name: text(displayName, 100),
      handle,
      avatarUrl: avatarRaw && /^https?:\/\//i.test(avatarRaw) ? avatarRaw.slice(0, 1500) : null,
      bio: text(description, 500),
      followersCount: parseFollowerCount(followersRaw),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
function profileDto(row: ProfileRow, assets: AssetRow[] = []) {
  return {
    id: row.id, name: row.name, handle: row.handle, platform: row.platform, category: row.category,
    profileUrl: row.profile_url, avatarUrl: row.avatar_url, bio: row.bio, followersCount: row.followers_count, metadataStatus: row.metadata_status, collection: row.collection, country: row.country,
    favorite: row.favorite === 1, createdAt: row.created_at, updatedAt: row.updated_at,
    assets: assets.filter((asset) => asset.profile_id === row.id).map((asset) => ({ id: asset.id, name: asset.name, kind: asset.kind, mimeType: asset.mime_type, createdAt: asset.created_at, url: `/api/library/${asset.id}/content` })),
  };
}

referenceRoutes.get("/references", async (c) => {
  const q = c.req.query("q")?.trim().toLowerCase();
  const category = c.req.query("category")?.trim();
  const favorites = c.req.query("favorites") === "1";
  const collection = c.req.query("collection") === "internacional" ? "internacional" : c.req.query("collection") === "brasil" ? "brasil" : null;
  const clauses:string[]=[]; const values:Array<string|number>=[];
  if (collection) { values.push(collection); clauses.push(`collection=?${values.length}`); }
  if (q) { values.push(`%${q}%`); clauses.push(`(LOWER(name) LIKE ?${values.length} OR LOWER(COALESCE(handle,'')) LIKE ?${values.length})`); }
  if (category) { values.push(category); clauses.push(`category=?${values.length}`); }
  if (favorites) clauses.push("favorite=1");
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const profiles = (await c.env.DB.prepare(`SELECT id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,collection,country,created_at,updated_at FROM reference_profiles ${where} ORDER BY favorite DESC,updated_at DESC`).bind(...values).all<ProfileRow>()).results ?? [];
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
  const collection = body.collection === "internacional" ? "internacional" : "brasil";
  const country = body.country == null || body.country === "" ? null : text(body.country,80);
  const profileUrl = autoFromLink
    ? linkProfile!.profileUrl
    : body.profileUrl == null || body.profileUrl === "" ? null : text(body.profileUrl,500);

  if (!name || !p) return c.json({error:"invalid_reference_profile"},400);
  if (p === "tiktok" && profileUrl && !normalizeProfileLink(profileUrl)) {
    return c.json({error:"invalid_tiktok_profile_url"},400);
  }

  const metadata = autoFromLink && profileUrl && handle ? await fetchTikTokMetadata(profileUrl, handle) : null;
  const enrichedName = metadata?.name ?? name;
  const enrichedHandle = metadata?.handle ?? handle;
  const avatarUrl = metadata?.avatarUrl ?? null;
  const bio = metadata?.bio ?? null;
  const followersCount = metadata?.followersCount ?? null;
  const metadataStatus = metadata ? "fetched" : "fallback";
  const duplicate = profileUrl
    ? await c.env.DB.prepare("SELECT id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,collection,country,created_at,updated_at FROM reference_profiles WHERE profile_url=?1 LIMIT 1").bind(profileUrl).first<ProfileRow>()
    : null;
  if (duplicate) {
    if (metadata) {
      const now = new Date().toISOString();
      await c.env.DB.prepare("UPDATE reference_profiles SET name=?1,handle=?2,avatar_url=?3,bio=?4,followers_count=?5,metadata_status='fetched',updated_at=?6 WHERE id=?7")
        .bind(enrichedName,enrichedHandle,avatarUrl,bio,followersCount,now,duplicate.id).run();
      return c.json({ reference: profileDto({ ...duplicate, name:enrichedName!, handle:enrichedHandle, avatar_url:avatarUrl, bio, followers_count:followersCount, metadata_status:"fetched", updated_at:now }), duplicate:true, enriched:true },200);
    }
    return c.json({ reference: profileDto(duplicate), duplicate:true, enriched:false },200);
  }

  const id=crypto.randomUUID(), now=new Date().toISOString();
  await c.env.DB.prepare("INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,0,?11,?11,?12,?13)").bind(id,enrichedName,enrichedHandle,p,category,profileUrl,avatarUrl,bio,followersCount,metadataStatus,now,collection,country).run();
  return c.json({ reference:{id,name:enrichedName,handle:enrichedHandle,platform:p,category,profileUrl,avatarUrl,bio,followersCount,metadataStatus,collection,country,favorite:false,createdAt:now,updatedAt:now,assets:[]} },201);
});

referenceRoutes.post("/references/enrich-missing", async (c) => {
  const rows = (await c.env.DB.prepare(
    "SELECT id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,collection,country,created_at,updated_at FROM reference_profiles WHERE platform='tiktok' AND profile_url IS NOT NULL AND (avatar_url IS NULL OR avatar_url='') AND metadata_status!='blocked' ORDER BY updated_at DESC LIMIT 8"
  ).all<ProfileRow>()).results ?? [];

  if (!rows.length) return c.json({ processed:0, enriched:0, remaining:0 });

  const collected = await Promise.all(rows.map(async (row) => {
    if (!row.profile_url || !row.handle) return { row, metadata:null };
    const metadata = await fetchTikTokMetadata(row.profile_url, row.handle);
    return { row, metadata };
  }));

  let enriched = 0;
  for (const { row, metadata } of collected) {
    const now = new Date().toISOString();
    if (!metadata) {
      await c.env.DB.prepare("UPDATE reference_profiles SET metadata_status='blocked',updated_at=?1 WHERE id=?2").bind(now,row.id).run();
      continue;
    }
    await c.env.DB.prepare(
      "UPDATE reference_profiles SET name=?1,handle=?2,avatar_url=?3,bio=?4,followers_count=COALESCE(?5,followers_count),metadata_status='fetched',updated_at=?6 WHERE id=?7"
    ).bind(metadata.name ?? row.name,metadata.handle ?? row.handle,metadata.avatarUrl,metadata.bio,metadata.followersCount,now,row.id).run();
    if (metadata.avatarUrl) enriched += 1;
  }

  const remaining = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM reference_profiles WHERE platform='tiktok' AND profile_url IS NOT NULL AND (avatar_url IS NULL OR avatar_url='') AND metadata_status!='blocked'"
  ).first<{n:number}>();

  return c.json({ processed:rows.length, enriched, remaining:remaining?.n ?? 0 });
});

referenceRoutes.patch("/references/:id", async (c) => {
  const body:Record<string,unknown> = await c.req.json().catch(() => ({}));
  const current=await c.env.DB.prepare("SELECT id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,collection,country,created_at,updated_at FROM reference_profiles WHERE id=?1").bind(c.req.param("id")).first<ProfileRow>();
  if(!current) return c.json({error:"reference_not_found"},404);
  const name=body.name === undefined ? current.name : text(body.name,100);
  const handle=body.handle === undefined ? current.handle : body.handle == null || body.handle === "" ? null : text(body.handle,100);
  const p=body.platform === undefined ? current.platform : platform(body.platform);
  const category=body.category === undefined ? current.category : text(body.category,60);
  const profileUrl=body.profileUrl === undefined ? current.profile_url : body.profileUrl == null || body.profileUrl === "" ? null : text(body.profileUrl,500);
  const favorite=body.favorite === undefined ? current.favorite === 1 : typeof body.favorite === "boolean" ? body.favorite : null;
  const collection=body.collection === undefined ? current.collection : body.collection === "internacional" ? "internacional" : body.collection === "brasil" ? "brasil" : null;
  const country=body.country === undefined ? current.country : body.country == null || body.country === "" ? null : text(body.country,80);
  if(!name || !p || !category || favorite===null || !collection) return c.json({error:"invalid_reference_profile"},400);
  const now=new Date().toISOString();
  await c.env.DB.prepare("UPDATE reference_profiles SET name=?1,handle=?2,platform=?3,category=?4,profile_url=?5,favorite=?6,collection=?7,country=?8,updated_at=?9 WHERE id=?10").bind(name,handle,p,category,profileUrl,favorite?1:0,collection,country,now,current.id).run();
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
