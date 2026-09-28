import { Hono } from "hono";

type Bindings = { POYO_API_KEY?: string; POYO_BASE_URL?: string };

type JsonRecord = Record<string, unknown>;

export const providerAccountRoutes = new Hono<{ Bindings: Bindings }>();

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonRecord : null;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isBalanceKey(key: string): boolean {
  const normalized = key.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return normalized.includes("balance") || normalized.includes("credit");
}

function findBalance(value: unknown, depth = 0): number | null {
  if (depth > 6) return null;
  const record = asRecord(value);
  if (!record) return null;

  const preferred = [
    "balance",
    "credits",
    "credit",
    "available_credits",
    "availableCredits",
    "credit_balance",
    "creditBalance",
    "available_balance",
    "availableBalance",
    "remaining_credits",
    "remainingCredits",
    "remaining_balance",
    "remainingBalance",
  ];

  for (const key of preferred) {
    const candidate = finiteNumber(record[key]);
    if (candidate !== null) return candidate;
  }

  for (const [key, nested] of Object.entries(record)) {
    if (!isBalanceKey(key)) continue;
    const candidate = finiteNumber(nested);
    if (candidate !== null) return candidate;
    const nestedCandidate = findBalance(nested, depth + 1);
    if (nestedCandidate !== null) return nestedCandidate;
  }

  for (const nested of Object.values(record)) {
    const nestedCandidate = findBalance(nested, depth + 1);
    if (nestedCandidate !== null) return nestedCandidate;
  }

  return null;
}

export function extractPoyoCredits(payload: unknown): number | null {
  const direct = finiteNumber(payload);
  if (direct !== null) return direct;
  const root = asRecord(payload);
  if (!root) return null;
  const dataDirect = finiteNumber(root.data);
  if (dataDirect !== null) return dataDirect;
  return findBalance(root);
}

providerAccountRoutes.get("/provider-account", async (c) => {
  const apiKey = c.env.POYO_API_KEY?.trim();
  if (!apiKey) return c.json({ error: "provider_not_configured" }, 503);
  const base = (c.env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
  try {
    const response = await fetch(`${base}/api/user/balance`, {
      headers: { Authorization: `Bearer ${apiKey}`, "X-PoYo-Source": "majustudio" },
    });
    const payload = await response.json<unknown>().catch(() => null);
    if (!response.ok) return c.json({ error: `provider_balance_${response.status}` }, 502);
    const credits = extractPoyoCredits(payload);
    if (credits === null) return c.json({ error: "provider_balance_unrecognized" }, 502);
    return c.json({ provider: "poyo", credits, fetchedAt: new Date().toISOString() }, 200, {
      "Cache-Control": "no-store",
    });
  } catch {
    return c.json({ error: "provider_balance_unavailable" }, 502);
  }
});
