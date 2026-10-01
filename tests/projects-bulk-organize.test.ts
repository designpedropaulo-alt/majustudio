import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("projects bulk organization", () => {
  const source = fs.readFileSync("src/client/main.tsx", "utf8");
  const css = fs.readFileSync("src/client/projects.css", "utf8");

  it("supports project sorting modes without mutating the source list", () => {
    expect(source).toContain('type ProjectSort = "updated-desc" | "created-desc" | "name-asc" | "name-desc"');
    expect(source).toContain("return [...projects].sort");
    expect(source).toContain('value="updated-desc"');
    expect(source).toContain('value="created-desc"');
    expect(source).toContain('value="name-asc"');
    expect(source).toContain('value="name-desc"');
  });

  it("supports visible selection and bulk deletion through the existing project delete route", () => {
    expect(source).toContain("const [selectedIds, setSelectedIds]");
    expect(source).toContain("function toggleAllVisible()");
    expect(source).toContain("async function removeSelected()");
    expect(source).toContain('fetch(`/api/projects/${id}`, { method: "DELETE" })');
    expect(source).toContain("Selecionar visíveis");
    expect(source).toContain("Excluir selecionados");
  });

  it("keeps failed deletions selected and styles selected cards", () => {
    expect(source).toContain("setSelectedIds(new Set(failures))");
    expect(source).toContain('projectCardCompact ${selected ? "selected" : ""}');
    expect(css).toContain(".projectCardCompact.selected");
    expect(css).toContain(".projectsBulkBar.active");
    expect(css).toContain(".projectSelect:has(input:checked)");
  });
});
