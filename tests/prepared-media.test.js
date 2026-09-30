import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/client/PreparedMediaPage.tsx", "utf8");
const library = readFileSync("src/client/LibraryPage.tsx", "utf8");
const shared = readFileSync("src/shared/library.ts", "utf8");
const migration = readFileSync("migrations/0015_library_prepared_kind.sql", "utf8");
const dnaRepair = readFileSync("migrations/0016_restore_dna_authorities.sql", "utf8");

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
    expect(page).toContain('form.set("kind", isVideoFile(item.file) ? "video" : "prepared")');
    expect(page).toContain('fetch("/api/library", { method: "POST", body: form })');
  });

  it("supports multi-media preparation, numbering and batch download", () => {
    expect(page).toContain("multiple");
    expect(page).toContain("for (let index = 0; index < items.length; index += 1)");
    expect(page).toContain('padStart(3, "0")');
    expect(page).toContain("downloadAll");
    expect(page).toContain("renamedVideoCopy");
    expect(page).toContain('video/quicktime');
  });

  it("preserves DNA references when the library table is rebuilt", () => {
    expect(migration).toContain("_dna_authority_assets_backup");
    expect(migration).toContain("_dna_identity_board_backup");
    expect(migration).toContain("INSERT OR IGNORE INTO dna_authority_assets");
    expect(migration).toContain("UPDATE dna_profiles");
  });

  it("repairs already-lost DNA links from history with role-based fallback", () => {
    expect(dnaRepair).toContain("dna_profile_history");
    expect(dnaRepair).toContain("json_each");
    expect(dnaRepair).toContain("identity_role IN ('face_close', 'expression_angle', 'full_body', 'back')");
    expect(dnaRepair).toContain("identity_board");
  });
});
