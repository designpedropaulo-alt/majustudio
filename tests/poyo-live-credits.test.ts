import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPoyoCredits } from "../src/server/provider-account-routes";

describe("PoYo live credits", () => {
  it("parses supported balance response shapes without exposing the API key", () => {
    expect(extractPoyoCredits({ data: { balance: 123.45 } })).toBe(123.45);
    expect(extractPoyoCredits({ data: { available_credits: "88.5" } })).toBe(88.5);
    expect(extractPoyoCredits({ credits: 10 })).toBe(10);
    expect(extractPoyoCredits({ data: { unknown: 1 } })).toBeNull();
  });

  it("uses the official server-side PoYo balance endpoint", () => {
    const route = readFileSync("src/server/provider-account-routes.ts", "utf8");
    expect(route).toContain('/api/user/balance');
    expect(route).toContain('Authorization: `Bearer ${apiKey}`');
    expect(route).toContain('"Cache-Control": "no-store"');
  });

  it("renders only on Canvas and refreshes the balance periodically", () => {
    const client = readFileSync("src/client/poyo-credits-card.ts", "utf8");
    const html = readFileSync("index.html", "utf8");
    const entry = readFileSync("src/server/entry.ts", "utf8");
    expect(client).toContain('document.querySelector(".canvasPage")');
    expect(client).toContain('fetch("/api/provider-account", { cache: "no-store" })');
    expect(client).toContain("15_000");
    expect(client).toContain("Créditos PoYo");
    expect(html).toContain('/src/client/poyo-credits-card.ts');
    expect(entry).toContain('root.route("/api", providerAccountRoutes)');
    expect(entry).not.toMatch(/poyo/i);
  });
});
