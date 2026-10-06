import { describe, expect, it } from "vitest";
import { duplicateProjectName } from "../src/server/project-duplicate";

describe("project duplicate naming", () => {
  it("creates a bounded copy name", () => {
    expect(duplicateProjectName("Projeto Maju")).toBe("Projeto Maju — cópia");
  });
});
