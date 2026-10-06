import { Hono } from "hono";

type Bindings = { DB: D1Database; POYO_API_KEY?: string; POYO_BASE_URL?: string };
type JsonRecord = Record<string, unknown>;
type BalanceSnapshot = { provider: "poyo"; credits: number; fetchedAt: string; cachedAt: number; cacheKey: string };
type BalanceCacheRow = { cache_key: string; provider: string; credits: number; fetched_at: string; updated_at: string };
type BalanceCooldown = { cacheKey: string; retryAt: number };
type BalanceCooldownRow = { cache_key: string; retry_at: string };

class ProviderBalanceError extends Error {
  constructor(public readonly status: number, public readonly retryAt?: number) {
    super(`provider_balance_${status}`);
    this.name = "ProviderBalanceError";
  }
}

export const providerAccountRoutes = new Hono<{ Bindings: Bindings }>();

const BALANCE_TTL_MS = 60_000;
const DEFAULT_RATE_LIMIT_MS = 60_000;
let balanceSnapshot: BalanceSnapshot | null = null;
let balanceRequest: Promise<BalanceSnapshot> | null = null;
let balanceRequestKey: string | null = null;
let balanceCooldown: BalanceCooldown | null = null;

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

export function providerStatusFromError(error: string): number {
  const match = error.match(/^provider_balance_(\d{3})$/);
  if (!match) return 502;
  const status = Number(match[1]);
  return status >= 400 && status <= 599 ? status : 502;
}

export function retryAtFromHeader(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return now + seconds * 1000;
  const absolute = Date.parse(value);
  return Number.isFinite(absolute) && absolute > now ? absolute : null;
}

function retryPayload(retryAt: number) {
  return {
    error: "provider_balance_429",
    retryAt: new Date(retryAt).toISOString(),
    retryAfterSeconds: Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)),
  };
}

async function loadPersistedBalance(db: D1Database, cacheKey: string): Promise<BalanceSnapshot | null> {
  const row = await db.prepare(
    `SELECT cache_key, provider, credits, fetched_at, updated_at
     FROM provider_balance_cache
     WHERE cache_key = ?1`
  ).bind(cacheKey).first<BalanceCacheRow>();
  if (!row || row.provider !== "poyo" || !Number.isFinite(row.credits)) return null;
  const cachedAt = Date.parse(row.updated_at);
  return { provider: "poyo", credits: row.credits, fetchedAt: row.fetched_at, cachedAt: Number.isFinite(cachedAt) ? cachedAt : 0, cacheKey: row.cache_key };
}

async function persistBalance(db: D1Database, snapshot: BalanceSnapshot) {
  const updatedAt = new Date(snapshot.cachedAt).toISOString();
  await db.prepare(
    `INSERT INTO provider_balance_cache(cache_key, provider, credits, fetched_at, updated_at)
     VALUES(?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(cache_key) DO UPDATE SET
       provider = excluded.provider,
       credits = excluded.credits,
       fetched_at = excluded.fetched_at,
       updated_at = excluded.updated_at`
  ).bind(snapshot.cacheKey, snapshot.provider, snapshot.credits, snapshot.fetchedAt, updatedAt).run();
}

async function loadPersistedCooldown(db: D1Database, cacheKey: string): Promise<BalanceCooldown | null> {
  const row = await db.prepare(
    `SELECT cache_key, retry_at
     FROM provider_balance_cooldown
     WHERE cache_key = ?1`
  ).bind(cacheKey).first<BalanceCooldownRow>();
  if (!row) return null;
  const retryAt = Date.parse(row.retry_at);
  return Number.isFinite(retryAt) ? { cacheKey: row.cache_key, retryAt } : null;
}

async function persistCooldown(db: D1Database, cooldown: BalanceCooldown) {
  const retryAt = new Date(cooldown.retryAt).toISOString();
  const updatedAt = new Date().toISOString();
  await db.prepare(
    `INSERT INTO provider_balance_cooldown(cache_key, retry_at, updated_at)
     VALUES(?1, ?2, ?3)
     ON CONFLICT(cache_key) DO UPDATE SET
       retry_at = excluded.retry_at,
       updated_at = excluded.updated_at`
  ).bind(cooldown.cacheKey, retryAt, updatedAt).run();
}

async function clearPersistedCooldown(db: D1Database, cacheKey: string) {
  await db.prepare(`DELETE FROM provider_balance_cooldown WHERE cache_key = ?1`).bind(cacheKey).run();
}

async function fetchBalance(base: string, apiKey: string, cacheKey: string): Promise<BalanceSnapshot> {
  const response = await fetch(`${base}/api/user/balance`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-PoYo-Source": "majustudio",
      Accept: "application/json",
    },
  });
  const raw = await response.text().catch(() => "");
  let payload: unknown = null;
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw) as unknown;
    } catch {
      const numeric = Number(raw.trim());
      payload = Number.isFinite(numeric) ? numeric : null;
    }
  }

  if (!response.ok) {
    const retryAt = response.status === 429
      ? retryAtFromHeader(response.headers.get("Retry-After")) ?? Date.now() + DEFAULT_RATE_LIMIT_MS
      : undefined;
    throw new ProviderBalanceError(response.status, retryAt);
  }

  const root = asRecord(payload);
  const businessCode = finiteNumber(root?.code);
  if (businessCode !== null && businessCode >= 400) {
    const retryAt = businessCode === 429 ? Date.now() + DEFAULT_RATE_LIMIT_MS : undefined;
    throw new ProviderBalanceError(businessCode, retryAt);
  }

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
  const forceRefresh = c.req.query("refresh") === "1";

  const memoryCached = balanceSnapshot?.cacheKey === cacheKey ? balanceSnapshot : null;
  const persisted = memoryCached ?? await loadPersistedBalance(c.env.DB, cacheKey);
  const memoryCooldown = balanceCooldown?.cacheKey === cacheKey ? balanceCooldown : null;
  const persistedCooldown = memoryCooldown ?? await loadPersistedCooldown(c.env.DB, cacheKey);

  if (persistedCooldown && persistedCooldown.retryAt > now) {
    balanceCooldown = persistedCooldown;
    if (persisted) {
      balanceSnapshot = persisted;
      return c.json({
        provider: persisted.provider,
        credits: persisted.credits,
        fetchedAt: persisted.fetchedAt,
        cached: true,
        stale: true,
        warning: "provider_balance_429",
        retryAt: new Date(persistedCooldown.retryAt).toISOString(),
        retryAfterSeconds: Math.max(1, Math.ceil((persistedCooldown.retryAt - now) / 1000)),
      }, 200, { "Cache-Control": "private, max-age=30" });
    }
    const retry = retryPayload(persistedCooldown.retryAt);
    return c.json(retry, 429, {
      "Cache-Control": "no-store",
      "Retry-After": String(retry.retryAfterSeconds),
    });
  }

  if (persistedCooldown && persistedCooldown.retryAt <= now) {
    balanceCooldown = null;
    await clearPersistedCooldown(c.env.DB, cacheKey);
  }

  if (!forceRefresh && persisted && now - persisted.cachedAt < BALANCE_TTL_MS) {
    balanceSnapshot = persisted;
    return c.json({ provider: persisted.provider, credits: persisted.credits, fetchedAt: persisted.fetchedAt, cached: true }, 200, {
      "Cache-Control": "private, max-age=30",
    });
  }

  try {
    if (!balanceRequest || balanceRequestKey !== cacheKey) {
      balanceRequestKey = cacheKey;
      balanceRequest = fetchBalance(base, apiKey, cacheKey).finally(() => {
        balanceRequest = null;
        balanceRequestKey = null;
      });
    }

    const fresh = await balanceRequest;
    balanceCooldown = null;
    balanceSnapshot = fresh;
    await Promise.all([
      persistBalance(c.env.DB, fresh),
      clearPersistedCooldown(c.env.DB, cacheKey),
    ]);
    return c.json({ provider: fresh.provider, credits: fresh.credits, fetchedAt: fresh.fetchedAt, cached: false }, 200, {
      "Cache-Control": "private, max-age=30",
    });
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : "provider_balance_unavailable";
    const providerError = cause instanceof ProviderBalanceError ? cause : null;

    if (providerError?.status === 429 && providerError.retryAt) {
      balanceCooldown = { cacheKey, retryAt: providerError.retryAt };
      await persistCooldown(c.env.DB, balanceCooldown);
    }

    const fallback = persisted ?? await loadPersistedBalance(c.env.DB, cacheKey);
    if (fallback) {
      balanceSnapshot = fallback;
      return c.json({
        provider: fallback.provider,
        credits: fallback.credits,
        fetchedAt: fallback.fetchedAt,
        cached: true,
        stale: true,
        warning: error,
        ...(providerError?.retryAt ? {
          retryAt: new Date(providerError.retryAt).toISOString(),
          retryAfterSeconds: Math.max(1, Math.ceil((providerError.retryAt - Date.now()) / 1000)),
        } : {}),
      }, 200, { "Cache-Control": "private, max-age=30" });
    }

    if (providerError?.status === 429 && providerError.retryAt) {
      const retry = retryPayload(providerError.retryAt);
      return c.json(retry, 429, {
        "Cache-Control": "no-store",
        "Retry-After": String(retry.retryAfterSeconds),
      });
    }

    return c.json({ error }, providerStatusFromError(error) as 400 | 401 | 402 | 403 | 404 | 408 | 409 | 429 | 500 | 502 | 503 | 504, {
      "Cache-Control": "no-store",
    });
  }
});
