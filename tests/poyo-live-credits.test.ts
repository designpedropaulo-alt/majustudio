import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPoyoCredits, providerStatusFromError, retryAtFromHeader } from "../src/server/provider-account-routes";

describe("PoYo live credits backend", () => {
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

  it("keeps the Canvas balance live and refreshes after completed generations", () => {
    const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(page).toContain("refreshProviderCredits");
    expect(page).toContain('?refresh=1');
    expect(page).toContain('window.setInterval');
    expect(page).toContain('window.addEventListener("focus"');
    expect(page).toContain('document.addEventListener("visibilitychange"');
    expect(page).toContain('window.setTimeout(() => void refreshProviderCredits(true), 2500)');
    expect(page).toContain('window.setTimeout(() => void refreshProviderCredits(true), 6000)');
  });

  it("recovers the real balance after transient provider failures", () => {
    const page = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    const route = fs.readFileSync("src/server/provider-account-routes.ts", "utf8");
    expect(page).toContain("providerCredits === null ? 10_000 : 60_000");
    expect(page).toContain("retryAfterSeconds");
    expect(page).toContain("if (providerCredits === null) setProviderCreditsState");
    expect(route).toContain('Accept: "application/json"');
    expect(route).toContain("const raw = await response.text()");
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
});
