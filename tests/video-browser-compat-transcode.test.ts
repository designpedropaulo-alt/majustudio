import fs from "node:fs";
import { describe, expect, it } from "vitest";

const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");

describe("Canvas direct video upload", () => {
  it("does not block upload on browser transcoding", () => {
    expect(upload).toContain('stage: isVideo ? "Enviando vídeo original" : "Preparando upload"');
    expect(upload).toContain('form.append("file", file)');
    expect(upload).not.toContain("transcodeVideoForBrowser");
    expect(upload).not.toContain("Convertendo vídeo para compatibilidade");
    expect(upload).not.toContain("canDecodeVideoFrame");
  });

  it("bounds the network upload so a node cannot stay busy forever", () => {
    expect(upload).toContain("request.timeout = 120_000");
    expect(upload).toContain('request.addEventListener("timeout"');
    expect(upload).toContain('stage: "Falha no upload"');
  });

  it("keeps manual frame extraction available after a successful video upload", () => {
    expect(upload).toContain("extractFrameFromVideo");
    expect(upload).toContain("Extrair frame");
    expect(upload).toContain('node.assetMediaKind === "video"');
  });
});
