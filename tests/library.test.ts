import { describe, expect, it } from "vitest";
import { normalizeIdentityVariant, normalizeLibraryKind, normalizeLibraryName } from "../src/shared/library";

describe("library contracts", () => {
  it("accepts only supported library kinds", () => {
    expect(normalizeLibraryKind("generated_image")).toBe("generated_image");
    expect(normalizeLibraryKind("video")).toBe("video");
    expect(normalizeLibraryKind("identity")).toBe("identity");
    expect(normalizeLibraryKind("reference")).toBeNull();
  });

  it("accepts only supported identity variants", () => {
    expect(normalizeIdentityVariant("face")).toBe("face");
    expect(normalizeIdentityVariant("half_body")).toBe("half_body");
    expect(normalizeIdentityVariant("full_body")).toBe("full_body");
    expect(normalizeIdentityVariant("back")).toBe("back");
    expect(normalizeIdentityVariant("identity_board")).toBe("identity_board");
    expect(normalizeIdentityVariant("profile")).toBeNull();
  });

  it("normalizes library names", () => {
    expect(normalizeLibraryName("  MAJU   rosto  ")).toBe("MAJU rosto");
    expect(normalizeLibraryName(123)).toBeNull();
  });
});
