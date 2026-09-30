import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPoyoCredits } from "../src/server/provider-account-routes";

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

  it("uses the official balance endpoint with D1 persistence and explicit cached/refresh modes", () => {
    const route = fs.readFileSync("src/server/provider-account-routes.ts", "utf8");
    const migration = fs.readFileSync("migrations/0023_provider_balance_cache.sql", "utf8");
    expect(route).toContain('/api/user/balance');
    expect(route).toContain('Authorization: `Bearer ${apiKey}`');
    expect(route).toContain('c.req.query("cached") === "1"');
    expect(route).toContain('c.req.query("refresh") === "1"');
    expect(route).toContain("loadPersistedBalance");
    expect(route).toContain("persistBalance");
    expect(route).toContain("provider_balance_cache");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS provider_balance_cache");
  });

  it("loads cached balance without polling and only refreshes provider on explicit action", () => {
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(card).toContain('STORAGE_KEY = "majustudio-provider-balance"');
    expect(card).toContain('fetch("/api/provider-account?cached=1")');
    expect(card).toContain('fetch("/api/provider-account?refresh=1"');
    expect(card).not.toContain("setInterval");
    expect(card).not.toContain("POLL_MS");
    expect(card).toContain("erro ${match[1]}");
    expect(card).toContain("clique em Atualizar");
  });

  it("keeps the full zoom controls visible and aligned", () => {
    const css = fs.readFileSync("src/client/provider-credits.css", "utf8");
    expect(css).toContain("width:max-content !important");
    expect(css).toContain("display:flex !important");
    expect(css).toContain("align-items:center !important");
    expect(css).toContain("min-width:28px !important");
    expect(css).toContain("min-width:50px !important");
    expect(css).not.toContain(".canvasZoom:hover");
    expect(css).not.toContain("width:58px !important");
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
