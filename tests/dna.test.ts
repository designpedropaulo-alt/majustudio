import { describe, expect, it } from "vitest";
import {
  DEFAULT_DNA_RULES,
  DEFAULT_DNA_TRAITS,
  normalizeDnaAuthorityIds,
  normalizeDnaRules,
  normalizeDnaTraits,
} from "../src/shared/dna";

describe("DNA Maju contracts", () => {
  it("accepts the canonical default traits", () => {
    expect(normalizeDnaTraits(DEFAULT_DNA_TRAITS)).toEqual(DEFAULT_DNA_TRAITS);
  });

  it("rejects incomplete DNA traits", () => {
    expect(normalizeDnaTraits({ face: {} })).toBeNull();
  });

  it("accepts exactly four preservation rules", () => {
    expect(normalizeDnaRules(DEFAULT_DNA_RULES)).toEqual(DEFAULT_DNA_RULES);
    expect(normalizeDnaRules(DEFAULT_DNA_RULES.slice(0, 3))).toBeNull();
  });

  it("normalizes the four canonical authority slots", () => {
    expect(normalizeDnaAuthorityIds({
      face: "face-id",
      half_body: null,
      full_body: "body-id",
      back: null,
    })).toEqual({
      face: "face-id",
      half_body: null,
      full_body: "body-id",
      back: null,
    });

    expect(normalizeDnaAuthorityIds({ face: "face-id" })).toBeNull();
  });
});
