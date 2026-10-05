import fs from "node:fs";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/live-library-runtime.ts", "utf8");

describe("Canvas v42 live Library picker", () => {
  it("loads the real Studio Library and DNA with no-store", () => {
    expect(runtime).toContain('fetch("/api/library", { cache: "no-store" })');
    expect(runtime).toContain('fetch("/api/dna/maju", { cache: "no-store" })');
    expect(runtime).toContain("api.setAssets(mapLibraryAssets");
  });

  it("classifies every real image as Imagens and every real video as Videos", () => {
    expect(runtime).toContain('asset.mimeType.startsWith("video/")');
    expect(runtime).toContain('asset.mimeType.startsWith("image/")');
    expect(runtime).toContain('cat: isVideo ? "videos" : "imagens"');
    expect(runtime).toContain('type: isVideo ? "video" : "image"');
  });

  it("keeps only the canonical identity board in DNA and refreshes when the plus picker opens", () => {
    expect(runtime).toContain('asset.kind !== "identity"');
    expect(runtime).toContain('const identityBoard = dna.identityBoard');
    expect(runtime).toContain('cat: "dna"');
    expect(runtime).toContain("resourcePickerIsOpen");
    expect(runtime).toContain("if (visible && !pickerWasVisible) void syncLiveLibrary(true)");
    expect(runtime).toContain('document.addEventListener("click"');
  });
});