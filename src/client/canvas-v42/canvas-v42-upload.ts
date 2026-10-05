import { inferLibraryMediaKind, type LibraryAsset } from "../../shared/library";

export type V42UploadedAsset = {
  id: string;
  assetId: string;
  assetUrl: string;
  mediaKind: "image" | "video";
  name: string;
};

type UploadFetch = typeof fetch;

function libraryKindFor(file: File) {
  return inferLibraryMediaKind(file.name, file.type) === "video" ? "video" : "generated_image";
}

export async function uploadV42Files(
  files: File[],
  request: UploadFetch = fetch,
): Promise<V42UploadedAsset[]> {
  const uploaded: V42UploadedAsset[] = [];

  for (const file of files) {
    const mediaKind = inferLibraryMediaKind(file.name, file.type);
    if (!mediaKind) throw new Error("v42_upload_media_required");

    const form = new FormData();
    form.set("file", file);
    form.set("kind", libraryKindFor(file));
    form.set("name", file.name.replace(/\.[^.]+$/, ""));

    const response = await request("/api/library", { method: "POST", body: form });
    if (!response.ok) {
      let code = "v42_upload_failed";
      try {
        const payload = await response.json() as { error?: string };
        if (payload.error) code = payload.error;
      } catch {
        // Keep stable fallback when the server did not return JSON.
      }
      throw new Error(code);
    }

    const payload = await response.json() as { asset: LibraryAsset };
    uploaded.push({
      id: payload.asset.id,
      assetId: payload.asset.id,
      assetUrl: payload.asset.url,
      mediaKind: inferLibraryMediaKind(payload.asset.name, payload.asset.mimeType) ?? mediaKind,
      name: payload.asset.name,
    });
  }

  return uploaded;
}
