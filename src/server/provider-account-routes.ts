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

export function extractPoyoCredits(payload: unknown): number | null {
  const root = asRecord(payload);
  if (!root) return null;
  const candidates: unknown[] = [];
  const keys = ["balance", "credits", "available_credits", "availableCredits", "credit_balance", "creditBalance", "available_balance", "availableBalance"];
  for (const key of keys) candidates.push(root[key]);
  const data = asRecord(root.data);
  if (data) for (const key of keys) candidates.push(data[key]);
  for (const candidate of candidates) {
    const value = finiteNumber(candidate);
    if (value !== null) return value;
  }
  return null;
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
