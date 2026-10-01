import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { libraryAssetNode } from "../src/server/library-canvas";

describe("positioned Library reuse", () => {
  it("creates a media node at an explicit Canvas position", () => {
    const node = libraryAssetNode({ id: "asset-1", name: "Cena", mime_type: "image/png" }, 640, 360);
    expect(node).toMatchObject({ x: 640, y: 360, assetId: "asset-1", assetMediaKind: "image" });
  });

  it("accepts x/y in the Library-to-Canvas route", () => {
    const route = fs.readFileSync("src/server/canvas-routes.ts", "utf8");
    expect(route).toContain("assetId?: unknown; x?: unknown; y?: unknown");
    expect(route).toContain("appendLibraryAssetToProjectCanvas");
  });
});
