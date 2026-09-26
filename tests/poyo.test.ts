import { describe, expect, it } from "vitest";
import { parsePoyoCredits, poyoImagePrompt, publicProviderMediaUrl, PROVIDER_MEDIA_PUBLIC_ORIGIN } from "../src/server/poyo";

describe("PoYo balance parser", () => {
  it("reads direct credits", () => {
    expect(parsePoyoCredits({ credits: 123.5 })).toBe(123.5);
  });

  it("reads nested credit balance values", () => {
    expect(parsePoyoCredits({ data: { credit_balance: { available: "456.25" } } })).toBe(456.25);
  });

  it("does not mistake unrelated numeric fields for credits", () => {
    expect(parsePoyoCredits({ data: { id: 123, usage: 44 } })).toBeNull();
  });

  it("reads alternate available balance envelopes", () => {
    expect(parsePoyoCredits({ result: { available_balance: "99" } })).toBe(99);
  });
});

describe("PoYo provider-media transport", () => {
  it("rewrites only signed provider-media URLs to the dedicated public worker", () => {
    const signed = "https://majustudio.designpedropaulo.workers.dev/api/provider-media/asset-1?exp=123&sig=abc";
    expect(publicProviderMediaUrl(signed)).toBe(`${PROVIDER_MEDIA_PUBLIC_ORIGIN}/api/provider-media/asset-1?exp=123&sig=abc`);
  });

  it("leaves unrelated URLs untouched", () => {
    const url = "https://example.com/reference.png";
    expect(publicProviderMediaUrl(url)).toBe(url);
  });
});

describe("PoYo image prompt", () => {
  it("clarifies MAJU is a fictional adult and preserves the user direction", () => {
    const prompt = poyoImagePrompt("maju em frente ao espelho");
    expect(prompt).toContain("original fictional adult AI influencer");
    expect(prompt).toContain("safe, non-sexual, fully clothed");
    expect(prompt).toContain("maju em frente ao espelho");
  });
});
