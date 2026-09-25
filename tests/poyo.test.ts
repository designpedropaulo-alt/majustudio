import { describe, expect, it } from "vitest";
import { parsePoyoCredits } from "../src/server/poyo";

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
