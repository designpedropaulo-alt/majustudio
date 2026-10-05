import { describe, expect, it } from "vitest";
import { inferLibraryMediaKind } from "../src/shared/library";

describe("v42 upload media detection", () => {
  it("accepts common image extensions when browser MIME is missing", () => {
    expect(inferLibraryMediaKind("foto.jpg", "")).toBe("image");
    expect(inferLibraryMediaKind("foto.jpeg", "application/octet-stream")).toBe("image");
    expect(inferLibraryMediaKind("foto.heic", "")).toBe("image");
    expect(inferLibraryMediaKind("foto.heif", "")).toBe("image");
    expect(inferLibraryMediaKind("foto.webp", "")).toBe("image");
  });

  it("accepts common video extensions when browser MIME is missing", () => {
    expect(inferLibraryMediaKind("clip.mp4", "")).toBe("video");
    expect(inferLibraryMediaKind("clip.mov", "application/octet-stream")).toBe("video");
  });

  it("still rejects unknown file types", () => {
    expect(inferLibraryMediaKind("arquivo.bin", "")).toBeNull();
  });
});
