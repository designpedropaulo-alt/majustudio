import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/client/PreparedMediaPage.tsx", "utf8");
const library = readFileSync("src/client/LibraryPage.tsx", "utf8");
const shared = readFileSync("src/shared/library.ts", "utf8");
const migration = readFileSync("migrations/0015_library_prepared_kind.sql", "utf8");

describe("Prepared media", () => {
  it("adds Prontas as an official library kind", () => {
    expect(shared).toContain('"prepared"');
    expect(shared).toContain('value === "prepared"');
    expect(migration).toContain("'prepared'");
    expect(library).toContain('{ value: "prepared", label: "Prontas" }');
    expect(library).toContain('if (asset.kind === "prepared") return "Pronta"');
  });

  it("keeps prepared assets out of the generic upload category selector", () => {
    expect(library).toContain('Exclude<LibraryKind, "prepared">');
    expect(library).not.toContain('{ value: "prepared", label: "Pronta" },');
  });

  it("re-encodes selected images before saving a new prepared copy", () => {
    expect(page).toContain("createImageBitmap(file)");
    expect(page).toContain("context.drawImage(bitmap, 0, 0)");
    expect(page).toContain("canvas.toBlob");
    expect(page).toContain('form.set("kind", "prepared")');
    expect(page).toContain('fetch("/api/library", { method: "POST", body: form })');
  });

  it("supports multi-image preparation, numbering and batch download", () => {
    expect(page).toContain("multiple");
    expect(page).toContain("for (let index = 0; index < items.length; index += 1)");
    expect(page).toContain('padStart(3, "0")');
    expect(page).toContain("downloadAll");
  });

  it("preserves current identity columns while widening only the library kind", () => {
    expect(migration).toContain("identity_variant");
    expect(migration).toContain("identity_role");
    expect(migration).toContain("INSERT INTO library_assets_v3");
    expect(migration).toContain("SELECT\n  id, name, kind, identity_variant, mime_type, size_bytes, r2_key, created_at, identity_role");
  });
});
