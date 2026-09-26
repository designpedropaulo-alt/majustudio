type Bindings = {
  MAJUSTUDIO: Fetcher;
};

const PROVIDER_MEDIA_PREFIX = "/api/provider-media/";

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ ok: true, service: "majustudio-provider-media" });
    }

    if (request.method !== "GET" || !url.pathname.startsWith(PROVIDER_MEDIA_PREFIX)) {
      return new Response("Not found", { status: 404 });
    }

    const upstream = new URL(`${url.pathname}${url.search}`, "https://majustudio.internal");
    const headers = new Headers();
    const accept = request.headers.get("Accept");
    if (accept) headers.set("Accept", accept);

    return env.MAJUSTUDIO.fetch(new Request(upstream, {
      method: "GET",
      headers,
    }));
  },
};
