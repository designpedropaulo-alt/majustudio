import fs from "node:fs";
import { describe, expect, it } from "vitest";

const html = fs.readFileSync("index.html", "utf8");
const upload = fs.readFileSync("src/client/CanvasUploadControl.tsx", "utf8");
const batch = fs.readFileSync("src/client/CanvasBatchUploadControl.tsx", "utf8");
const dna = fs.readFileSync("src/client/CanvasDnaPreview.tsx", "utf8");
const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
const utility = fs.readFileSync("src/client/media-download.ts", "utf8");

describe("Canvas media downloads", () => {
  it("does not load an imperative generic download entrypoint", () => {
    expect(html).not.toContain("canvas-media-downloads.ts");
  });

  it("renders native download actions for uploads, extracted frames, reference batches and DNA", () => {
    expect(upload).toContain("downloadMedia(node.assetUrl!");
    expect(upload).toContain(">Baixar</button>");
    expect(batch).toContain("downloadMediaBatch");
    expect(batch).toContain(">Baixar mídias</button>");
    expect(dna).toContain("downloadMediaBatch");
    expect(dna).toContain("downloadMedia(downloadItems[0].url");
  });

  it("keeps native result image/video download actions in the React Canvas", () => {
    expect(canvas).toContain('onClick={() => downloadResult(node)}>Baixar</button>');
    expect(canvas).toContain('onClick={() => downloadResult(node)}>Baixar vídeo</button>');
  });

  it("forces local file downloads with MIME-aware filenames", () => {
    expect(utility).toContain("response.blob()");
    expect(utility).toContain("anchor.download");
    expect(utility).toContain("URL.createObjectURL(blob)");
    expect(utility).toContain("downloadMediaBatch");
  });

  it("contains no MutationObserver or DOM scanning for media action injection", () => {
    expect(upload).not.toContain("MutationObserver");
    expect(batch).not.toContain("MutationObserver");
    expect(dna).not.toContain("MutationObserver");
    expect(utility).not.toContain("MutationObserver");
    expect(utility).not.toContain("querySelector");
  });
});
