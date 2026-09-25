import { describe, expect, it } from "vitest";
import {
  DEFAULT_DNA_RULES,
  DEFAULT_DNA_TRAITS,
  normalizeDnaAuthorityIds,
  normalizeDnaRules,
  normalizeDnaTraits,
  normalizeIdentityBoardId,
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

  it("normalizes grouped authority arrays instead of single fixed slots", () => {
    expect(normalizeDnaAuthorityIds({
      face_close: ["face-1", "face-2", "face-1"],
      expression_angle: ["expression-1"],
      full_body: ["body-1"],
      back: [],
    })).toEqual({
      face_close: ["face-1", "face-2"],
      expression_angle: ["expression-1"],
      full_body: ["body-1"],
      back: [],
    });

    expect(normalizeDnaAuthorityIds({ face_close: ["face-1"] })).toBeNull();
  });

  it("keeps Identity Board separate from authority groups", () => {
    expect(normalizeIdentityBoardId("board-1")).toBe("board-1");
    expect(normalizeIdentityBoardId(null)).toBeNull();
    expect(normalizeDnaAuthorityIds({
      face_close: [], expression_angle: [], full_body: [], back: [], identity_board: ["board-1"],
    })).toEqual({ face_close: [], expression_angle: [], full_body: [], back: [] });
  });
});
