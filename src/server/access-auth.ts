export type AccessBindings = {
  TEAM_DOMAIN?: string;
  POLICY_AUD?: string;
};

type JwtHeader = {
  alg?: unknown;
  kid?: unknown;
};

type JwtPayload = {
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  nbf?: unknown;
  email?: unknown;
};

type AccessJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
type JwkCache = {
  teamDomain: string;
  expiresAt: number;
  keys: AccessJwk[];
};

let jwkCache: JwkCache | null = null;

const PROTECTED_MUTATIONS: Array<(method: string, path: string) => boolean> = [
  (method, path) => method === "POST" && path === "/api/projects",
  (method, path) => ["PUT", "PATCH", "DELETE"].includes(method) && path.startsWith("/api/projects/"),
  (method, path) => method === "POST" && path === "/api/library",
  (method, path) => method === "DELETE" && path.startsWith("/api/library/"),
  (method, path) => method === "PATCH" && path === "/api/dna/maju",
  (method, path) => method === "POST" && path === "/api/canvas-assets",
  (method, path) => method === "DELETE" && path.startsWith("/api/canvas-assets/"),
  (method, path) => method === "POST" && path === "/api/generation-runs",
  (method, path) => method === "POST" && path === "/api/video-quote",
  (method, path) => method === "POST" && path === "/api/agent-control/command",
  (method, path) => method === "POST" && path === "/api/agent-control/cancel-current",
];

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return bytes;
}

function decodeJson<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

function normalizeTeamDomain(value: string) {
  return value.trim().replace(/\/$/, "");
}

function audienceMatches(aud: unknown, expected: string) {
  if (typeof aud === "string") return aud === expected;
  return Array.isArray(aud) && aud.some((entry) => entry === expected);
}

async function getAccessKeys(teamDomain: string) {
  const now = Date.now();
  if (jwkCache && jwkCache.teamDomain === teamDomain && jwkCache.expiresAt > now) return jwkCache.keys;

  const response = await fetch(`${teamDomain}/cdn-cgi/access/certs`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error(`access_jwks_http_${response.status}`);
  const payload = await response.json() as { keys?: unknown };
  if (!Array.isArray(payload.keys) || !payload.keys.length) throw new Error("access_jwks_missing");

  const keys = payload.keys as AccessJwk[];
  jwkCache = { teamDomain, keys, expiresAt: now + 5 * 60 * 1000 };
  return keys;
}

async function verifyAccessJwt(token: string, teamDomain: string, audience: string) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("access_jwt_format");

  const header = decodeJson<JwtHeader>(parts[0]);
  const payload = decodeJson<JwtPayload>(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("access_jwt_header");
  if (payload.iss !== teamDomain) throw new Error("access_jwt_issuer");
  if (!audienceMatches(payload.aud, audience)) throw new Error("access_jwt_audience");

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) throw new Error("access_jwt_expired");
  if (typeof payload.nbf === "number" && payload.nbf > nowSeconds + 30) throw new Error("access_jwt_not_active");

  const keys = await getAccessKeys(teamDomain);
  const jwk = keys.find((candidate) => candidate.kid === header.kid);
  if (!jwk) throw new Error("access_jwt_key_missing");

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const verified = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    decodeBase64Url(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  );
  if (!verified) throw new Error("access_jwt_signature");

  return payload;
}

export function isProtectedStudioMutation(request: Request) {
  const method = request.method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return false;
  const path = new URL(request.url).pathname;
  return PROTECTED_MUTATIONS.some((matches) => matches(method, path));
}

export async function requireStudioAccess(request: Request, env: AccessBindings): Promise<Response | null> {
  if (!isProtectedStudioMutation(request)) return null;

  const teamDomain = typeof env.TEAM_DOMAIN === "string" ? normalizeTeamDomain(env.TEAM_DOMAIN) : "";
  const audience = typeof env.POLICY_AUD === "string" ? env.POLICY_AUD.trim() : "";
  if (!teamDomain || !audience) {
    return Response.json({ error: "studio_access_not_configured" }, { status: 503 });
  }
  if (!teamDomain.startsWith("https://") || !teamDomain.endsWith(".cloudflareaccess.com")) {
    return Response.json({ error: "studio_access_invalid_team_domain" }, { status: 503 });
  }

  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return Response.json({ error: "studio_access_required" }, { status: 401 });

  try {
    await verifyAccessJwt(token, teamDomain, audience);
    return null;
  } catch {
    return Response.json({ error: "studio_access_invalid" }, { status: 403 });
  }
}
