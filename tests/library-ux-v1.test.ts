import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Library UX v1", () => {
  const page = fs.readFileSync("src/client/LibraryPage.tsx", "utf8");
  const css = fs.readFileSync("src/client/library.css", "utf8");

  it("supports category counts and sorting", () => {
    expect(page).toContain("libraryFilterCount");
    expect(page).toContain("Mais recentes");
    expect(page).toContain("Mais antigas");
    expect(page).toContain("Nome A–Z");
  });

  it("opens assets in an in-app preview instead of a new tab", () => {
    expect(page).toContain("setPreviewAsset(asset)");
    expect(page).toContain("libraryPreviewBackdrop");
    expect(page).not.toContain('target="_blank"');
    expect(css).toContain(".libraryPreviewStage img");
    expect(css).toContain("object-fit: contain");
  });

  it("keeps download and delete actions available", () => {
    expect(page).toContain("download={asset.name}");
    expect(page).toContain("remove(asset)");
  });
});
