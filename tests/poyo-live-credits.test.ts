import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPoyoCredits, providerStatusFromError } from "../src/server/provider-account-routes";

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

  it("uses the official balance endpoint and D1 only as a persisted fallback", () => {
    const route = fs.readFileSync("src/server/provider-account-routes.ts", "utf8");
    const migration = fs.readFileSync("migrations/0023_provider_balance_cache.sql", "utf8");
    expect(route).toContain('/api/user/balance');
    expect(route).toContain('Authorization: `Bearer ${apiKey}`');
    expect(route).toContain('c.req.query("refresh") === "1"');
    expect(route).not.toContain('c.req.query("cached")');
    expect(route).toContain("loadPersistedBalance");
    expect(route).toContain("persistBalance");
    expect(route).toContain("providerStatusFromError(error)");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS provider_balance_cache");
  });

  it("queries balance once on mount, never polls, and only force-refreshes on user action", () => {
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(card).toContain('STORAGE_KEY = "majustudio-provider-balance"');
    expect(card).toContain('force ? "/api/provider-account?refresh=1" : "/api/provider-account"');
    expect(card).toContain("useEffect(() => { void requestBalance(false); }, [requestBalance])");
    expect(card).toContain("onClick={() => void requestBalance(true)}");
    expect(card).not.toContain("setInterval");
    expect(card).not.toContain("POLL_MS");
    expect(card).not.toContain("?cached=1");
  });

  it("keeps provider CSS independent from Canvas zoom and leaves Canvas V2 as the final zoom owner", () => {
    const providerCss = fs.readFileSync("src/client/provider-credits.css", "utf8");
    const canvasV2 = fs.readFileSync("src/client/canvas-v2.css", "utf8");
    expect(providerCss).not.toContain("canvasZoom");
    expect(canvasV2).toContain("/* Zoom is a separate utility and never sits under the launcher. */");
    expect(canvasV2).toContain(".canvasPage.contextualCanvas .canvasZoom");
    expect(canvasV2).toContain("width:max-content !important");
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
