import fs from "node:fs";
import { describe, expect, it } from "vitest";

const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const worker = fs.readFileSync("public/ffmpeg/worker.js", "utf8");

describe("Canvas browser video compatibility fallback", () => {
  it("transcodes videos that expose metadata but no decodable video frame", () => {
    expect(upload).toContain("video.videoWidth > 0 && video.videoHeight > 0");
    expect(upload).toContain("Convertendo vídeo para compatibilidade");
    expect(upload).toContain("transcodeVideoForBrowser");
    expect(upload).toContain("libx264");
    expect(upload).toContain("yuv420p");
  });

  it("uses a same-origin class worker instead of a cross-origin FFmpeg worker", () => {
    expect(upload).toContain('const classWorkerURL = `${window.location.origin}/ffmpeg/worker.js`');
    expect(upload).toContain("ffmpeg.load({ classWorkerURL, coreURL, wasmURL })");
    expect(worker).toContain('case "LOAD"');
    expect(worker).toContain('case "EXEC"');
    expect(worker).toContain('case "WRITE_FILE"');
    expect(worker).toContain('case "READ_FILE"');
    expect(worker).toContain('type: "ERROR"');
  });

  it("bounds FFmpeg on both the worker and browser client so conversion always exits", () => {
    expect(worker).toContain("DEFAULT_EXEC_TIMEOUT_MS = 90000");
    expect(worker).toContain("timeout = DEFAULT_EXEC_TIMEOUT_MS");
    expect(worker).not.toContain("timeout = -1");
    expect(upload).toContain("function withTimeout<T>");
    expect(upload).toContain('20_000, "video_transcode_load_timeout"');
    expect(upload).toContain('60_000, "video_transcode_exec_timeout"');
  });

  it("falls back to uploading the original video instead of leaving the node stuck", () => {
    expect(upload).toContain("uploadFile = file;");
    expect(upload).toContain("Conversão indisponível · enviando original");
    expect(upload).toContain("Enviando o vídeo original");
  });

  it("keeps normal videos on the fast path", () => {
    expect(upload).toContain("const compatible = await canDecodeVideoFrame(file)");
    expect(upload).toContain("uploadFile = !compatible");
  });
});
