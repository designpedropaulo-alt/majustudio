function credentials() {
  const clientId = String(process.env.CF_ACCESS_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.CF_ACCESS_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    throw new Error("Cloudflare Access Service Token ausente: configure CF_ACCESS_CLIENT_ID e CF_ACCESS_CLIENT_SECRET");
  }
  return { clientId, clientSecret };
}

export function accessHeaders(extra = {}) {
  const { clientId, clientSecret } = credentials();
  return {
    "CF-Access-Client-Id": clientId,
    "CF-Access-Client-Secret": clientSecret,
    ...extra,
  };
}

export function accessConfigured() {
  return Boolean(String(process.env.CF_ACCESS_CLIENT_ID || "").trim() && String(process.env.CF_ACCESS_CLIENT_SECRET || "").trim());
}
