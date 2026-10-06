import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import { canvasBoardToV42, mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "../src/client/canvas-v42/canvas-v42-adapter";
import { uploadV42Files } from "../src/client/canvas-v42/canvas-v42-upload";

function baseNode(id: string, kind: CanvasNode["kind"]): CanvasNode {
  return {
    id,
    kind,
    x: 0,
    y: 0,
    title: kind,
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "free",
  };
}

describe("Canvas v42 real uploads", () => {
  it("uploads image and video through the existing library route", async () => {
    const request = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const form = init?.body as FormData;
      const file = form.get("file") as File;
      const kind = form.get("kind");
      const id = file.type.startsWith("video/") ? "video-1" : "image-1";
      return new Response(JSON.stringify({
        asset: {
          id,
          name: file.name,
          kind,
          identityVariant: null,
          identityRole: null,
          mimeType: file.type,
          sizeBytes: file.size,
          createdAt: new Date(0).toISOString(),
          url: `/api/library/${id}/content`,
          favorite: false,
          sourceType: "upload",
          sourceRef: null,
        },
      }), { status: 201, headers: { "content-type": "application/json" } });
    });

    const files = [
      new File(["img"], "ref.png", { type: "image/png" }),
      new File(["vid"], "clip.mp4", { type: "video/mp4" }),
    ];
    const uploaded = await uploadV42Files(files, request as typeof fetch);

    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][0]).toBe("/api/library");
    expect((request.mock.calls[0][1]?.body as FormData).get("kind")).toBe("generated_image");
    expect((request.mock.calls[1][1]?.body as FormData).get("kind")).toBe("video");
    expect(uploaded.map((item) => item.mediaKind)).toEqual(["image", "video"]);
    expect(uploaded.map((item) => item.assetUrl)).toEqual(["/api/library/image-1/content", "/api/library/video-1/content"]);
  });

  it("persists multiref assets and upload-node media in the real board", () => {
    const base: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [baseNode("refs", "reference_batch"), baseNode("upload", "upload")],
      edges: [],
      groups: [],
    };
    const snapshot: V42BoardSnapshot = {
      viewport: base.viewport,
      nodes: [
        {
          id: "refs",
          kind: "multiref",
          x: 20,
          y: 30,
          title: "Múltiplas refs",
          prompt: "",
          refs: [
            { id: "ref-a", assetId: "asset-a", assetUrl: "/api/library/asset-a/content" },
            { id: "ref-b", assetId: "asset-b", assetUrl: "/api/library/asset-b/content" },
          ],
          results: [],
          activeResultIndex: 0,
        },
        {
          id: "upload",
          kind: "upload",
          x: 200,
          y: 40,
          title: "Upload",
          prompt: "",
          refs: [],
          results: [{ id: "upload-asset", assetId: "asset-video", assetUrl: "/api/library/asset-video/content", mediaKind: "video" }],
          activeResultIndex: 0,
        },
      ],
      edges: [],
    };

    const merged = mergeV42IntoCanvasBoard(snapshot, base);
    const refs = merged.nodes.find((node) => node.id === "refs")!;
    const upload = merged.nodes.find((node) => node.id === "upload")!;
    expect(refs.referenceItems?.map((item) => item.assetId)).toEqual(["asset-a", "asset-b"]);
    expect(refs.referenceItems?.every((item) => item.role === "reference")).toBe(true);
    expect(upload.assetId).toBe("asset-video");
    expect(upload.assetUrl).toBe("/api/library/asset-video/content");
    expect(upload.assetMediaKind).toBe("video");

    const roundtrip = canvasBoardToV42(merged);
    expect(roundtrip.nodes.find((node) => node.id === "refs")?.refs).toHaveLength(2);
    expect(roundtrip.nodes.find((node) => node.id === "upload")?.results[0]).toMatchObject({ assetId: "asset-video", mediaKind: "video" });
  });

  it("wires the real picker only for a project-backed croqui runtime", () => {
    const page = fs.readFileSync("src/client/canvas-v42/CanvasV42Page.tsx", "utf8");
    const preview = fs.readFileSync("src/client/canvas-v42/preview.tsx", "utf8");
    const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
    expect(page).toContain('type="file" hidden');
    expect(page).toContain('multiple={uploadTarget?.mode === "references"}');
    expect(page).toContain('pickFiles(node.id, "references")');
    expect(page).toContain('pickFiles(node.id, "upload")');
    expect(preview).toContain("new V42CroquiRuntimeBridge(projectId)");
    expect(preview).toContain("bridge.upload(files)");
    expect(bridge).toContain("uploadV42Files(files)");
    const connected = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
    expect(connected).toContain("uploadedAssetForCanvas");
    expect(connected).toContain("addResourceToSnapshot(");
    expect(connected).toContain("arquivo(s) adicionado(s) ao Canvas");
  });
});
