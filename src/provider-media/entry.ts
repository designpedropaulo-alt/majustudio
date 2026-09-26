type Bindings = {
  MAJUSTUDIO: Fetcher;
  MEDIA: R2Bucket;
};

type AuthorizedMedia = {
  id: string;
  r2Key: string;
  mimeType: string;
  sizeBytes: number;
};

const PROVIDER_MEDIA_PREFIX = "/api/provider-media/";

async function authorize(url: URL, env: Bindings): Promise<Response> {
  const assetId = decodeURIComponent(url.pathname.slice(PROVIDER_MEDIA_PREFIX.length));
  const upstream = new URL(`/api/provider-media-authorize/${encodeURIComponent(assetId)}${url.search}`, "https://majustudio.internal");
  return env.MAJUSTUDIO.fetch(new Request(upstream, { method: "GET" }));
}

async function serveProviderMedia(request: Request, env: Bindings): Promise<Response> {
  const url = new URL(request.url);
  const auth = await authorize(url, env);
  if (!auth.ok) return new Response(await auth.text(), { status: auth.status, headers: { "Content-Type": auth.headers.get("content-type") || "text/plain" } });
  const media = await auth.json<AuthorizedMedia>();

  if (request.method === "HEAD") {
    const object = await env.MEDIA.head(media.r2Key);
    if (!object) return new Response("Not found", { status: 404 });
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    if (!headers.get("Content-Type")) headers.set("Content-Type", media.mimeType);
    headers.set("Content-Length", String(object.size));
    headers.set("Cache-Control", "private, max-age=600");
    return new Response(null, { status: 200, headers });
  }

  const object = await env.MEDIA.get(media.r2Key);
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) headers.set("Content-Type", media.mimeType);
  headers.set("Content-Length", String(object.size));
  headers.set("Cache-Control", "private, max-age=600");
  return new Response(object.body, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const url = new URL(request.url);

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/health") {
      if (request.method === "HEAD") return new Response(null, { status: 200 });
      return Response.json({ ok: true, service: "majustudio-provider-media" });
    }

    if (request.method === "GET" && url.pathname === "/diagnostic/dna") {
      const response = await env.MAJUSTUDIO.fetch(new Request("https://majustudio.internal/api/provider-media-diagnostic/dna", { method: "GET" }));
      if (!response.ok) return response;
      const diagnostic = await response.json<{
        assetId: string;
        mimeType: string;
        sizeBytes: number;
        r2Key: string;
        r2Exists: boolean;
        r2Size: number | null;
        r2ContentType: string | null;
        signedPath: string;
      }>();
      const testUrl = new URL(diagnostic.signedPath, "https://majustudio-provider-media.internal").toString();
      const [head, get] = await Promise.all([
        serveProviderMedia(new Request(testUrl, { method: "HEAD" }), env),
        serveProviderMedia(new Request(testUrl, { method: "GET" }), env),
      ]);
      if (get.body) await get.body.cancel();
      const { signedPath: _signedPath, ...safe } = diagnostic;
      return Response.json({
        ...safe,
        head: { status: head.status, contentType: head.headers.get("content-type"), contentLength: head.headers.get("content-length") },
        get: { status: get.status, contentType: get.headers.get("content-type"), contentLength: get.headers.get("content-length") },
      });
    }

    if (request.method === "GET" && url.pathname === "/diagnostic/latest-generation") {
      return env.MAJUSTUDIO.fetch(new Request("https://majustudio.internal/api/provider-media-diagnostic/latest-generation", { method: "GET" }));
    }

    if (!["GET", "HEAD"].includes(request.method) || !url.pathname.startsWith(PROVIDER_MEDIA_PREFIX)) {
      return new Response("Not found", { status: 404 });
    }

    return serveProviderMedia(request, env);
  },
};
