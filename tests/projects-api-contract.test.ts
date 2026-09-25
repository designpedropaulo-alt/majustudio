import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync("src/server/index.ts", "utf8");

describe("projects api contract", () => {
  it("registers projects CRUD routes", () => {
    expect(source).toContain('app.get("/api/projects"');
    expect(source).toContain('app.get("/api/projects/:id"');
    expect(source).toContain('app.post("/api/projects"');
    expect(source).toContain('app.patch("/api/projects/:id"');
    expect(source).toContain('app.delete("/api/projects/:id"');
  });
});
