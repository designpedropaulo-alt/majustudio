import { Hono } from "hono";

type Bindings = { POYO_API_KEY?: string; POYO_BASE_URL?: string };
type JsonRecord = Record<string, unknown>;
type BalanceSnapshot = { provider: "poyo"; credits: number; fetchedAt: string; cachedAt: number; cacheKey: string };

export const providerAccountRoutes = new Hono<{ Bindings: Bindings }>();

const BALANCE_TTL_MS = 60_000;
const BALANCE_STALE_MS = 15 * 60_000;
let balanceSnapshot: BalanceSnapshot | null = null;
let balanceRequest: Promise<BalanceSnapshot> | null = null;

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
    "balance", "credits", "credit", "available_credits", "availableCredits",
    "credit_balance", "creditBalance", "available_balance", "availableBalance",
    "remaining_credits", "remainingCredits", "remaining_balance", "remainingBalance",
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

async function fetchBalance(base: string, apiKey: string, cacheKey: string): Promise<BalanceSnapshot> {
  const response = await fetch(`${base}/api/user/balance`, {
    headers: { Authorization: `Bearer ${apiKey}`, "X-PoYo-Source": "majustudio" },
  });
  const payload = await response.json<unknown>().catch(() => null);
  if (!response.ok) throw new Error(`provider_balance_${response.status}`);
  const credits = extractPoyoCredits(payload);
  if (credits === null) throw new Error("provider_balance_unrecognized");
  return { provider: "poyo", credits, fetchedAt: new Date().toISOString(), cachedAt: Date.now(), cacheKey };
}

providerAccountRoutes.get("/provider-account", async (c) => {
  const apiKey = c.env.POYO_API_KEY?.trim();
  if (!apiKey) return c.json({ error: "provider_not_configured" }, 503);
  const base = (c.env.POYO_BASE_URL?.trim() || "https://api.poyo.ai").replace(/\/$/, "");
  const cacheKey = `${base}:${apiKey.slice(-8)}`;
  const now = Date.now();
  const cached = balanceSnapshot?.cacheKey === cacheKey ? balanceSnapshot : null;

  if (cached && now - cached.cachedAt < BALANCE_TTL_MS) {
    return c.json({ provider: cached.provider, credits: cached.credits, fetchedAt: cached.fetchedAt, cached: true }, 200, {
      "Cache-Control": "private, max-age=30",
    });
  }

  try {
    if (!balanceRequest) {
      balanceRequest = fetchBalance(base, apiKey, cacheKey).finally(() => { balanceRequest = null; });
    }
    const fresh = await balanceRequest;
    balanceSnapshot = fresh;
    return c.json({ provider: fresh.provider, credits: fresh.credits, fetchedAt: fresh.fetchedAt, cached: false }, 200, {
      "Cache-Control": "private, max-age=30",
    });
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : "provider_balance_unavailable";
    if (cached && now - cached.cachedAt < BALANCE_STALE_MS) {
      return c.json({
        provider: cached.provider,
        credits: cached.credits,
        fetchedAt: cached.fetchedAt,
        cached: true,
        stale: true,
        warning: error,
      }, 200, { "Cache-Control": "private, max-age=30" });
    }
    return c.json({ error }, 502);
  }
});
