import { describe, expect, it } from "vitest";
import { libraryAssetNode } from "../src/server/library-canvas";

describe("library asset Canvas reuse", () => {
  it("creates an image upload node that references the original Library asset", () => {
    const node = libraryAssetNode({ id: "lib-image", name: "Editorial", mime_type: "image/png" }, 120, 220);
    expect(node).toMatchObject({
      kind: "upload",
      x: 120,
      y: 220,
      title: "Editorial",
      assetId: "lib-image",
      assetUrl: "/api/library/lib-image/content",
      assetMediaKind: "image",
    });
  });

  it("detects video media without copying the asset", () => {
    const node = libraryAssetNode({ id: "lib-video", name: "Motion", mime_type: "video/mp4" }, 0, 0);
    expect(node.assetId).toBe("lib-video");
    expect(node.assetMediaKind).toBe("video");
    expect(node.assetUrl).toBe("/api/library/lib-video/content");
  });
});
