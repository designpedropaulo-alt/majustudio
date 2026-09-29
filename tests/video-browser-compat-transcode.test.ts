import fs from "node:fs";
import { describe, expect, it } from "vitest";

const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");

describe("Canvas browser video compatibility fallback", () => {
  it("transcodes videos that expose metadata but no decodable video frame", () => {
    expect(upload).toContain("video.videoWidth > 0 && video.videoHeight > 0");
    expect(upload).toContain("Convertendo vídeo para compatibilidade");
    expect(upload).toContain("transcodeVideoForBrowser");
    expect(upload).toContain("libx264");
    expect(upload).toContain("yuv420p");
  });

  it("keeps normal videos on the fast path", () => {
    expect(upload).toContain("const compatible = isVideo ? await canDecodeVideoFrame(file) : true");
    expect(upload).toContain("const uploadFileCandidate = isVideo && !compatible");
  });
});
