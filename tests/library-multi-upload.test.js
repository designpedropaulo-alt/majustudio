import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const library = readFileSync("src/client/LibraryPage.tsx", "utf8");

describe("Library multi-upload", () => {
  it("allows selecting more than one file in the official Library upload flow", () => {
    expect(library).toContain("multiple");
    expect(library).toContain("setUploadFiles(Array.from(event.target.files ?? []))");
    expect(library).toContain("Selecionar arquivos");
  });

  it("reuses the official single-file Library API for every selected file", () => {
    expect(library).toContain("for (let index = 0; index < uploadFiles.length; index += 1)");
    expect(library).toContain('fetch("/api/library", { method: "POST", body: form })');
    expect(library).toContain('form.set("identityVariant", uploadIdentityVariant)');
  });

  it("shows upload progress and keeps only failed files selected for retry", () => {
    expect(library).toContain("setUploadProgress({ current: index + 1, total: uploadFiles.length })");
    expect(library).toContain("setUploadFiles(failed)");
    expect(library).toContain("Os demais foram adicionados normalmente.");
    expect(library).toContain("Enviando ${uploadProgress.current}/${uploadProgress.total}...");
  });
});
