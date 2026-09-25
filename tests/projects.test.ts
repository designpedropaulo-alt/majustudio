import { describe, expect, it } from "vitest";
import { normalizeProjectName } from "../src/shared/projects";

describe("project contract", () => {
  it("normalizes valid names", () => {
    expect(normalizeProjectName("  Editorial   Verão  ")).toBe("Editorial Verão");
  });

  it("rejects empty and oversized names", () => {
    expect(normalizeProjectName("   ")).toBeNull();
    expect(normalizeProjectName("x".repeat(81))).toBeNull();
  });

  it("rejects non-string values", () => {
    expect(normalizeProjectName(null)).toBeNull();
    expect(normalizeProjectName(123)).toBeNull();
  });
});
