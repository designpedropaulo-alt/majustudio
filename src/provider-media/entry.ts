type Bindings = {
  MAJUSTUDIO: Fetcher;
};

const PROVIDER_MEDIA_PREFIX = "/api/provider-media/";

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const url = new URL(request.url);

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/health") {
      if (request.method === "HEAD") return new Response(null, { status: 200 });
      return Response.json({ ok: true, service: "majustudio-provider-media" });
    }

    if (request.method === "GET" && url.pathname === "/diagnostic/dna") {
      return env.MAJUSTUDIO.fetch(new Request("https://majustudio.internal/api/provider-media-diagnostic/dna", {
        method: "GET",
      }));
    }

    if (!["GET", "HEAD"].includes(request.method) || !url.pathname.startsWith(PROVIDER_MEDIA_PREFIX)) {
      return new Response("Not found", { status: 404 });
    }

    // Providers may preflight remote media URLs with HEAD before downloading them.
    // The main signed-media endpoint is GET-only, so validate/fetch upstream with GET
    // and strip the body for HEAD while preserving status and media headers.
    const upstream = new URL(`${url.pathname}${url.search}`, "https://majustudio.internal");
    const headers = new Headers();
    const accept = request.headers.get("Accept");
    if (accept) headers.set("Accept", accept);

    const response = await env.MAJUSTUDIO.fetch(new Request(upstream, {
      method: "GET",
      headers,
    }));

    if (request.method === "HEAD") {
      return new Response(null, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    }

    return response;
  },
};
