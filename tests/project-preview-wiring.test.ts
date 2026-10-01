import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("project preview wiring", () => {
  it("mounts preview routes and loads previews with projects", () => {
    const entry = fs.readFileSync("src/server/entry.ts", "utf8");
    const routes = fs.readFileSync("src/server/project-preview-routes.ts", "utf8");
    const client = fs.readFileSync("src/client/main.tsx", "utf8");
    expect(entry).toContain('root.route("/api", projectPreviewRoutes)');
    expect(routes).toContain('get("/projects/previews"');
    expect(client).toContain('fetch("/api/projects/previews")');
    expect(client).toContain('className={`projectThumb tone${(index % 6) + 1} ${preview ? "hasPreview" : ""}`}');
  });

  it("keeps generated projects visually distinct from empty projects", () => {
    const client = fs.readFileSync("src/client/main.tsx", "utf8");
    const css = fs.readFileSync("src/client/projects.css", "utf8");
    expect(client).toContain('preview ? "Canvas" : "Projeto"');
    expect(client).toContain('<img src={preview.url}');
    expect(client).toContain('<video src={preview.url}');
    expect(css).toContain('.projectThumb:not(.hasPreview)');
    expect(css).toContain('.projectThumb img');
  });
});
