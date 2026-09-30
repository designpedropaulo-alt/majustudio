import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPoyoCredits, providerStatusFromError, retryAtFromHeader } from "../src/server/provider-account-routes";

describe("PoYo live credits", () => {
  it("parses supported balance response shapes without exposing the API key", () => {
    expect(extractPoyoCredits({ data: { balance: 123.45 } })).toBe(123.45);
    expect(extractPoyoCredits({ data: { available_credits: "88.5" } })).toBe(88.5);
    expect(extractPoyoCredits({ credits: 10 })).toBe(10);
    expect(extractPoyoCredits({ data: { account: { remainingCredits: "77.25" } } })).toBe(77.25);
    expect(extractPoyoCredits({ data: { wallet: { credit: "66" } } })).toBe(66);
    expect(extractPoyoCredits({ data: "55.5" })).toBe(55.5);
    expect(extractPoyoCredits({ code: 200, data: { unknown: 1 } })).toBeNull();
  });

  it("preserves real upstream HTTP status codes", () => {
    expect(providerStatusFromError("provider_balance_401")).toBe(401);
    expect(providerStatusFromError("provider_balance_402")).toBe(402);
    expect(providerStatusFromError("provider_balance_429")).toBe(429);
    expect(providerStatusFromError("provider_balance_500")).toBe(500);
    expect(providerStatusFromError("provider_balance_unrecognized")).toBe(502);
    expect(providerStatusFromError("provider_balance_999")).toBe(502);
  });

  it("parses Retry-After as seconds or an absolute date", () => {
    const now = Date.parse("2026-09-30T16:00:00.000Z");
    expect(retryAtFromHeader("60", now)).toBe(now + 60_000);
    expect(retryAtFromHeader("Wed, 30 Sep 2026 16:02:00 GMT", now)).toBe(now + 120_000);
    expect(retryAtFromHeader(null, now)).toBeNull();
  });

  it("persists 429 cooldown in D1 so Worker restarts cannot hammer the provider", () => {
    const route = fs.readFileSync("src/server/provider-account-routes.ts", "utf8");
    const balanceMigration = fs.readFileSync("migrations/0023_provider_balance_cache.sql", "utf8");
    const cooldownMigration = fs.readFileSync("migrations/0024_provider_balance_cooldown.sql", "utf8");
    expect(route).toContain('/api/user/balance');
    expect(route).toContain('Authorization: `Bearer ${apiKey}`');
    expect(route).toContain('response.headers.get("Retry-After")');
    expect(route).toContain("loadPersistedCooldown");
    expect(route).toContain("persistCooldown");
    expect(route).toContain("clearPersistedCooldown");
    expect(route).toContain("provider_balance_cooldown");
    expect(balanceMigration).toContain("CREATE TABLE IF NOT EXISTS provider_balance_cache");
    expect(cooldownMigration).toContain("CREATE TABLE IF NOT EXISTS provider_balance_cooldown");
  });

  it("queries once, never polls, preserves retryAt with stale balance, and retries only after cooldown expires", () => {
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(card).toContain('STORAGE_KEY = "majustudio-provider-balance"');
    expect(card).toContain('force ? "/api/provider-account?refresh=1" : "/api/provider-account"');
    expect(card).toContain("setRetryAt(payload.retryAt ? new Date(payload.retryAt) : null)");
    expect(card).toContain("disabled={loading || coolingDown}");
    expect(card).toContain("setTimeout(() => setRetryAt(null)");
    expect(card).not.toContain("setInterval");
    expect(card).not.toContain("POLL_MS");
  });

  it("keeps provider CSS independent and gives zoom alignment its own exact grid", () => {
    const providerCss = fs.readFileSync("src/client/provider-credits.css", "utf8");
    const zoomCss = fs.readFileSync("src/client/canvas-zoom.css", "utf8");
    expect(providerCss).not.toContain("canvasZoom");
    expect(zoomCss).toContain("grid-template-columns: 28px 48px 28px 58px !important");
    expect(zoomCss).toContain("place-items: center !important");
    expect(zoomCss).toContain("height: 38px !important");
  });

  it("renders exactly one balance card as a native React child of Canvas", () => {
    const main = fs.readFileSync("src/client/main.tsx", "utf8");
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    const html = fs.readFileSync("index.html", "utf8");
    const entry = fs.readFileSync("src/server/entry.ts", "utf8");
    expect(canvas).toContain('import { ProviderCreditsCard } from "./ProviderCreditsCard"');
    expect(canvas).toContain("<ProviderCreditsCard />");
    expect(main).not.toContain("<ProviderCreditsCard />");
    expect(card).toContain("Créditos {provider}");
    expect(card).toContain("data-provider-credits-card");
    expect(html).not.toContain("poyo-credits-card.ts");
    expect(entry).toContain('root.route("/api", providerAccountRoutes)');
    expect(entry).not.toMatch(/poyo/i);
  });
});
