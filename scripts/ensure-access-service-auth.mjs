import fs from "node:fs";

const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
const clientId = process.env.CF_ACCESS_CLIENT_ID?.trim();
const hostname = "majustudio.designpedropaulo.workers.dev";
const wrangler = fs.readFileSync("wrangler.toml", "utf8");
const policyAud = wrangler.match(/^POLICY_AUD\s*=\s*"([^"]+)"/m)?.[1]?.trim();

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

if (!apiToken || !accountId || !clientId || !policyAud) {
  fail("Cloudflare API/account/service-token/application configuration is incomplete");
}

async function cloudflare(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const detail = payload?.errors?.map((item) => item?.message).filter(Boolean).join("; ") || `HTTP ${response.status}`;
    fail(`Cloudflare Access API request failed for ${path}: ${detail}`);
  }
  return payload.result;
}

function domainMatches(value) {
  const normalized = String(value ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const domain = normalized.split("/")[0];
  if (domain === hostname) return true;
  if (domain.startsWith("*.") && hostname.endsWith(domain.slice(1))) return true;
  return false;
}

const apps = await cloudflare(`/accounts/${accountId}/access/apps?per_page=100`);
const app = apps.find((candidate) => candidate?.aud === policyAud)
  ?? apps.find((candidate) => domainMatches(candidate?.domain))
  ?? apps.find((candidate) => Array.isArray(candidate?.destinations)
    && candidate.destinations.some((destination) => domainMatches(destination?.uri)));
if (!app?.id) fail(`Access application for the configured POLICY_AUD/hostname was not found`);

const tokens = await cloudflare(`/accounts/${accountId}/access/service_tokens?per_page=100`);
const token = tokens.find((candidate) => candidate?.client_id === clientId);
if (!token?.id) fail("Configured Access service-token Client ID was not found in this Cloudflare account");
if (token.enabled === false) fail("Configured Access service token is disabled");
if (token.expires_at && new Date(token.expires_at).getTime() <= Date.now()) fail("Configured Access service token is expired");

const policies = await cloudflare(`/accounts/${accountId}/access/apps/${app.id}/policies?per_page=100`);
const matchesToken = (rule) => rule?.service_token?.token_id === token.id || rule?.any_valid_service_token;
const hasServiceAuth = policies.some((policy) => {
  const decision = String(policy?.decision ?? "").toLowerCase();
  return decision === "non_identity" && Array.isArray(policy?.include) && policy.include.some(matchesToken);
});

if (!hasServiceAuth) {
  await cloudflare(`/accounts/${accountId}/access/apps/${app.id}/policies`, {
    method: "POST",
    body: JSON.stringify({
      name: "MAJUSTUDIO CI service auth",
      decision: "non_identity",
      include: [{ service_token: { token_id: token.id } }],
    }),
  });
  console.log("PASS: created scoped Service Auth policy for the existing CI service token");
} else {
  console.log("PASS: scoped Service Auth policy already exists for the CI service token");
}
