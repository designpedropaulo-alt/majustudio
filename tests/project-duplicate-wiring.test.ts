import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isProtectedStudioMutation } from "../src/server/access-auth";

describe("project duplicate wiring", () => {
  it("mounts the duplicate route and exposes the project action", () => {
    const entry = fs.readFileSync("src/server/entry.ts", "utf8");
    const routes = fs.readFileSync("src/server/project-duplicate-routes.ts", "utf8");
    const client = fs.readFileSync("src/client/main.tsx", "utf8");
    expect(entry).toContain('root.route("/api", projectDuplicateRoutes)');
    expect(routes).toContain('post("/projects/:id/duplicate"');
    expect(client).toContain("Duplicar");
    expect(client).toContain('/duplicate`, { method: "POST" }');
  });

  it("protects the duplicate mutation with Studio Access", () => {
    expect(isProtectedStudioMutation(new Request("https://studio.test/api/projects/p1/duplicate", { method: "POST" }))).toBe(true);
  });
});
