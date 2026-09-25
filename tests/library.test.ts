import { describe, expect, it } from "vitest";
import { identityVariantForRole, normalizeIdentityRole, normalizeIdentityVariant, normalizeLibraryKind, normalizeLibraryName } from "../src/shared/library";

describe("library contracts", () => {
  it("accepts only supported library kinds", () => {
    expect(normalizeLibraryKind("generated_image")).toBe("generated_image");
    expect(normalizeLibraryKind("video")).toBe("video");
    expect(normalizeLibraryKind("identity")).toBe("identity");
    expect(normalizeLibraryKind("prepared")).toBe("prepared");
    expect(normalizeLibraryKind("reference")).toBeNull();
  });

  it("keeps storage variants compatible", () => {
    expect(normalizeIdentityVariant("face")).toBe("face");
    expect(normalizeIdentityVariant("half_body")).toBe("half_body");
    expect(normalizeIdentityVariant("full_body")).toBe("full_body");
    expect(normalizeIdentityVariant("back")).toBe("back");
    expect(normalizeIdentityVariant("identity_board")).toBe("identity_board");
    expect(normalizeIdentityVariant("profile")).toBeNull();
  });

  it("uses canonical identity roles as the Library taxonomy", () => {
    expect(normalizeIdentityRole("face_close")).toBe("face_close");
    expect(normalizeIdentityRole("expression_angle")).toBe("expression_angle");
    expect(normalizeIdentityRole("full_body")).toBe("full_body");
    expect(normalizeIdentityRole("back")).toBe("back");
    expect(normalizeIdentityRole("identity_board")).toBe("identity_board");
    expect(normalizeIdentityRole("half_body")).toBeNull();
    expect(identityVariantForRole("face_close")).toBe("face");
    expect(identityVariantForRole("expression_angle")).toBe("face");
  });

  it("normalizes library names", () => {
    expect(normalizeLibraryName("  MAJU   rosto  ")).toBe("MAJU rosto");
    expect(normalizeLibraryName(123)).toBeNull();
  });
});
