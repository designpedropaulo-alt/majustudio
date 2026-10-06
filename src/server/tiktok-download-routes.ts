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

function absoluteTikwmUrl(value: string | undefined) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) return `https://www.tikwm.com${value}`;
  return null;
}

async function resolveTikTok(url: string) {
  const endpoint = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`;
  const response = await fetch(endpoint, {
    headers: {
      accept: "application/json",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154 Safari/537.36",
    },
  });
  if (!response.ok) throw new Error("resolver_http_error");
  const payload = await response.json<TikwmPayload>().catch(() => null);
  if (!payload || payload.code !== 0 || !payload.data) throw new Error("resolver_failed");
  const videoUrl = absoluteTikwmUrl(payload.data.hdplay) ?? absoluteTikwmUrl(payload.data.play);
  if (!videoUrl) throw new Error("video_missing");
  const handle = payload.data.author?.unique_id?.trim();
  const title = payload.data.title?.trim();
  return {
    videoUrl,
    id: payload.data.id ?? null,
    name: title || (handle ? `TikTok · @${handle}` : "TikTok"),
    authorHandle: handle ? `@${handle}` : null,
    durationSeconds: typeof payload.data.duration === "number" && Number.isFinite(payload.data.duration)
      ? payload.data.duration
      : null,
    width: typeof payload.data.width === "number" && Number.isFinite(payload.data.width) ? payload.data.width : null,
    height: typeof payload.data.height === "number" && Number.isFinite(payload.data.height) ? payload.data.height : null,
    coverUrl: absoluteTikwmUrl(payload.data.cover),
  };
}

tiktokDownloadRoutes.post("/tiktok/resolve", async (c) => {
  const body = await c.req.json<{ url?: unknown }>().catch(() => null);
  const url = normalizeTikTokUrl(body?.url);
  if (!url) return c.json({ error: "invalid_tiktok_url" }, 400);
  try {
    const resolved = await resolveTikTok(url);
    return c.json({ sourceUrl: url, ...resolved });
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
    const response = await fetch(resolved.videoUrl, {
      headers: {
        accept: "video/mp4,video/*;q=0.9,*/*;q=0.8",
        referer: "https://www.tikwm.com/",
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154 Safari/537.36",
      },
    });
    if (!response.ok || !response.body) return c.json({ error: "video_fetch_failed" }, 502);

    const length = Number(response.headers.get("content-length") ?? 0);
    if (Number.isFinite(length) && length > 90 * 1024 * 1024) {
      return c.json({ error: "video_too_large" }, 413);
    }

    return new Response(response.body, {
      headers: {
        "content-type": response.headers.get("content-type") || "video/mp4",
        "content-length": response.headers.get("content-length") || "",
        "cache-control": "private, no-store",
        "x-majustudio-title": encodeURIComponent(resolved.name.slice(0, 120)),
        "x-majustudio-duration": resolved.durationSeconds == null ? "" : String(resolved.durationSeconds),
        "x-majustudio-width": resolved.width == null ? "" : String(resolved.width),
        "x-majustudio-height": resolved.height == null ? "" : String(resolved.height),
      },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "resolver_failed";
    return c.json({ error: code }, 502);
  }
});
