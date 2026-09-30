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

  it("uses the server-side provider balance endpoint with cache and stale fallback", () => {
    const route = fs.readFileSync("src/server/provider-account-routes.ts", "utf8");
    expect(route).toContain('/api/user/balance');
    expect(route).toContain('Authorization: `Bearer ${apiKey}`');
    expect(route).toContain("BALANCE_TTL_MS = 60_000");
    expect(route).toContain("BALANCE_STALE_MS = 15 * 60_000");
    expect(route).toContain("balanceRequest");
    expect(route).toContain("stale: true");
  });

  it("persists the last good balance in the browser and avoids aggressive polling", () => {
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    expect(card).toContain('STORAGE_KEY = "majustudio-provider-balance"');
    expect(card).toContain("saveStoredBalance");
    expect(card).toContain("loadStoredBalance");
    expect(card).toContain("POLL_MS = 5 * 60_000");
    expect(card).toContain("último saldo");
    expect(card).not.toContain('cache: "no-store"');
  });

  it("renders exactly one balance card as a native React child of Canvas", () => {
    const main = fs.readFileSync("src/client/main.tsx", "utf8");
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    const card = fs.readFileSync("src/client/ProviderCreditsCard.tsx", "utf8");
    const css = fs.readFileSync("src/client/provider-credits.css", "utf8");
    const html = fs.readFileSync("index.html", "utf8");
    const entry = fs.readFileSync("src/server/entry.ts", "utf8");

    expect(canvas).toContain('import { ProviderCreditsCard } from "./ProviderCreditsCard"');
    expect(canvas).toContain("<ProviderCreditsCard />");
    expect(main).not.toContain('import { ProviderCreditsCard } from "./ProviderCreditsCard"');
    expect(main).not.toContain("<ProviderCreditsCard />");
    expect(card).toContain('fetch("/api/provider-account")');
    expect(card).toContain("Créditos {provider}");
    expect(card).toContain("Saldo indisponível");
    expect(card).toContain("data-provider-credits-card");
    expect(css).toContain(".providerCreditsLive.offline i");
    expect(css).toContain(".canvasPage.contextualCanvas .canvasZoom");
    expect(html).not.toContain("poyo-credits-card.ts");
    expect(entry).toContain('root.route("/api", providerAccountRoutes)');
    expect(entry).not.toMatch(/poyo/i);
  });
});
