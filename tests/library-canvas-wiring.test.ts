import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isProtectedStudioMutation } from "../src/server/access-auth";

describe("Library to Canvas wiring", () => {
  it("exposes the project Canvas import route and Library action", () => {
    const routes = fs.readFileSync("src/server/canvas-routes.ts", "utf8");
    const library = fs.readFileSync("src/client/LibraryPage.tsx", "utf8");
    expect(routes).toContain('post("/projects/:id/canvas/library-assets"');
    expect(library).toContain("Usar no Canvas");
    expect(library).toContain("Adicionar ao Canvas");
    expect(library).toContain('/canvas/library-assets`');
  });

  it("protects the Canvas Library mutation with Studio Access", () => {
    expect(isProtectedStudioMutation(new Request("https://studio.test/api/projects/p1/canvas/library-assets", { method: "POST" }))).toBe(true);
  });
});
