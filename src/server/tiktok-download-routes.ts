import { Hono } from "hono";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };

type TikwmPayload = {
  code?: number;
  msg?: string;
  data?: {
    id?: string;
    title?: string;
    duration?: number;
    width?: number;
    height?: number;
    play?: string;
    hdplay?: string;
    wmplay?: string;
    cover?: string;
    author?: { unique_id?: string; nickname?: string };
  };
};

type BackupPayload = {
  title?: string;
  content_type?: string;
  video_id?: string;
  download_url?: string;
  author?: {
    username?: string;
    nickname?: string;
    duration?: number;
  };
};

type ResolvedTikTok = {
  videoUrls: string[];
  id: string | null;
  name: string;
  authorHandle: string | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  coverUrl: string | null;
  referer: string;
  resolver: "tikwm" | "backup";
};

export const tiktokDownloadRoutes = new Hono<{ Bindings: Bindings }>();

function normalizeTikTokUrl(value: unknown) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > 800) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const allowed = host === "tiktok.com"
      || host === "m.tiktok.com"
      || host === "vm.tiktok.com"
      || host === "vt.tiktok.com";
    if (!allowed) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function absoluteHttpUrl(value: string | undefined, base?: string) {
  if (!value) return null;
  try {
    const url = base ? new URL(value, base) : new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function resolveWithTikwm(url: string): Promise<ResolvedTikTok> {
  const endpoint = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`;
  const response = await fetch(endpoint, {
    headers: {
      accept: "application/json",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154 Safari/537.36",
    },
  });
  if (!response.ok) throw new Error(`tikwm_http_${response.status}`);
  const payload = await response.json<TikwmPayload>().catch(() => null);
  if (!payload || payload.code !== 0 || !payload.data) throw new Error("tikwm_failed");

  const videoUrls = [
    absoluteHttpUrl(payload.data.hdplay, "https://www.tikwm.com"),
    absoluteHttpUrl(payload.data.play, "https://www.tikwm.com"),
  ].filter((value, index, all): value is string => Boolean(value) && all.indexOf(value) === index);
  if (!videoUrls.length) throw new Error("tikwm_video_missing");

  const handle = payload.data.author?.unique_id?.trim();
  const title = payload.data.title?.trim();
  return {
    videoUrls,
    id: payload.data.id ?? null,
    name: title || (handle ? `TikTok · @${handle}` : "TikTok"),
    authorHandle: handle ? `@${handle}` : null,
    durationSeconds: typeof payload.data.duration === "number" && Number.isFinite(payload.data.duration)
      ? payload.data.duration
      : null,
    width: typeof payload.data.width === "number" && Number.isFinite(payload.data.width) ? payload.data.width : null,
    height: typeof payload.data.height === "number" && Number.isFinite(payload.data.height) ? payload.data.height : null,
    coverUrl: absoluteHttpUrl(payload.data.cover, "https://www.tikwm.com"),
    referer: "https://www.tikwm.com/",
    resolver: "tikwm",
  };
}

async function resolveWithBackup(url: string): Promise<ResolvedTikTok> {
  const endpoint = `https://tdownv4.sl-bjs.workers.dev/?down=${encodeURIComponent(url)}`;
  const response = await fetch(endpoint, {
    headers: {
      accept: "application/json",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154 Safari/537.36",
    },
  });
  if (!response.ok) throw new Error(`backup_http_${response.status}`);
  const payload = await response.json<BackupPayload>().catch(() => null);
  const videoUrl = absoluteHttpUrl(payload?.download_url);
  if (!payload || !videoUrl) throw new Error("backup_failed");
  const handle = payload.author?.username?.trim();
  const title = payload.title?.trim();
  return {
    videoUrls: [videoUrl],
    id: payload.video_id ?? null,
    name: title || (handle ? `TikTok · @${handle}` : "TikTok"),
    authorHandle: handle ? `@${handle}` : null,
    durationSeconds: typeof payload.author?.duration === "number" && Number.isFinite(payload.author.duration)
      ? payload.author.duration
      : null,
    width: null,
    height: null,
    coverUrl: null,
    referer: "https://www.tiktok.com/",
    resolver: "backup",
  };
}

async function resolveTikTok(url: string) {
  const errors: string[] = [];
  try {
    return await resolveWithTikwm(url);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "tikwm_failed");
  }

  try {
    return await resolveWithBackup(url);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "backup_failed");
  }

  throw new Error(`resolver_failed:${errors.join(",")}`);
}

async function fetchResolvedVideo(resolved: ResolvedTikTok) {
  let lastStatus = 0;
  for (const videoUrl of resolved.videoUrls) {
    try {
      const response = await fetch(videoUrl, {
        headers: {
          accept: "video/mp4,video/*;q=0.9,*/*;q=0.8",
          referer: resolved.referer,
          "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154 Safari/537.36",
        },
        redirect: "follow",
      });
      lastStatus = response.status;
      if (response.ok && response.body) return response;
    } catch {
      // Try the next rendition before failing the whole download.
    }
  }
  throw new Error(lastStatus ? `video_fetch_failed_${lastStatus}` : "video_fetch_failed");
}

tiktokDownloadRoutes.post("/tiktok/resolve", async (c) => {
  const body = await c.req.json<{ url?: unknown }>().catch(() => null);
  const url = normalizeTikTokUrl(body?.url);
  if (!url) return c.json({ error: "invalid_tiktok_url" }, 400);
  try {
    const resolved = await resolveTikTok(url);
    const { videoUrls: _videoUrls, referer: _referer, ...safe } = resolved;
    return c.json({ sourceUrl: url, ...safe });
  } catch (error) {
    const code = error instanceof Error ? error.message : "resolver_failed";
    return c.json({ error: code }, 502);
  }
});

tiktokDownloadRoutes.post("/tiktok/video", async (c) => {
  const body = await c.req.json<{ url?: unknown }>().catch(() => null);
  const url = normalizeTikTokUrl(body?.url);
  if (!url) return c.json({ error: "invalid_tiktok_url" }, 400);

  try {
    const resolved = await resolveTikTok(url);
    const response = await fetchResolvedVideo(resolved);

    const length = Number(response.headers.get("content-length") ?? 0);
    if (Number.isFinite(length) && length > 90 * 1024 * 1024) {
      return c.json({ error: "video_too_large" }, 413);
    }

    const headers = new Headers({
      "content-type": response.headers.get("content-type") || "video/mp4",
      "cache-control": "private, no-store",
      "x-majustudio-title": encodeURIComponent(resolved.name.slice(0, 120)),
      "x-majustudio-duration": resolved.durationSeconds == null ? "" : String(resolved.durationSeconds),
      "x-majustudio-width": resolved.width == null ? "" : String(resolved.width),
      "x-majustudio-height": resolved.height == null ? "" : String(resolved.height),
      "x-majustudio-resolver": resolved.resolver,
    });
    const contentLength = response.headers.get("content-length");
    if (contentLength) headers.set("content-length", contentLength);

    return new Response(response.body, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "resolver_failed";
    return c.json({ error: code }, 502);
  }
});
