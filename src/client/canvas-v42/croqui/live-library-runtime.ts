import type { LibraryAsset } from "../../../shared/library";
import type { DnaProfile } from "../../../shared/dna";
import type { CroquiApi, CroquiAsset } from "./dom-adapter";
import "./connected-runtime";

type LibraryPayload = { assets?: LibraryAsset[] };
type DnaPayload = { profile?: DnaProfile };

let syncPromise: Promise<void> | null = null;
let lastSyncAt = 0;
let pickerWasVisible = false;

function originFor(asset: LibraryAsset) {
  if (asset.sourceType === "generated") return "Resultado gerado";
  if (asset.sourceType === "upload") return "Upload";
  if (asset.sourceType === "prepared") return "Mídia preparada";
  return "Biblioteca";
}

function mapLibraryAssets(library: LibraryAsset[], dna: DnaProfile): CroquiAsset[] {
  const identityBoard = dna.identityBoard;
  const mapped = library
    .filter((asset) => asset.kind !== "identity" && asset.id !== identityBoard?.id)
    .flatMap<CroquiAsset>((asset) => {
      const isVideo = asset.kind === "video" || asset.mimeType.startsWith("video/");
      const isImage = !isVideo && (asset.kind === "generated_image" || asset.kind === "prepared" || asset.mimeType.startsWith("image/"));
      if (!isImage && !isVideo) return [];
      return [{
        id: asset.id,
        assetId: asset.id,
        name: asset.name,
        type: isVideo ? "video" : "image",
        cat: isVideo ? "videos" : "imagens",
        origin: originFor(asset),
        cls: isVideo ? "video" : asset.sourceType === "generated" ? "result" : asset.sourceType === "upload" ? "upload" : "",
        url: asset.url,
      }];
    });

  if (identityBoard) {
    mapped.unshift({
      id: identityBoard.id,
      assetId: identityBoard.id,
      name: identityBoard.name || "DNA MAJU",
      type: "dna",
      cat: "dna",
      origin: "DNA MAJU",
      cls: "dna",
      url: identityBoard.url,
    });
  }

  return mapped;
}

async function syncLiveLibrary(force = false) {
  const api = window.__V42_CROQUI_API__ as CroquiApi | undefined;
  if (!api) return;
  if (!force && Date.now() - lastSyncAt < 750) return;
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    const [libraryResponse, dnaResponse] = await Promise.all([
      fetch("/api/library", { cache: "no-store" }),
      fetch("/api/dna/maju", { cache: "no-store" }),
    ]);
    if (!libraryResponse.ok) throw new Error(`v42_live_library_failed:${libraryResponse.status}`);
    if (!dnaResponse.ok) throw new Error(`v42_live_dna_failed:${dnaResponse.status}`);

    const library = await libraryResponse.json() as LibraryPayload;
    const dna = await dnaResponse.json() as DnaPayload;
    if (!dna.profile) throw new Error("v42_live_dna_profile_missing");

    api.setAssets(mapLibraryAssets(library.assets ?? [], dna.profile));
    lastSyncAt = Date.now();
  })().catch((error) => {
    console.error("v42 live library picker", error);
    const title = document.getElementById("previewTitle");
    if (title) title.textContent = "Falha ao carregar Biblioteca";
    document.documentElement.classList.remove("v42-resource-boot");
  }).finally(() => {
    syncPromise = null;
  });

  return syncPromise;
}

function resourcePickerIsOpen() {
  const list = document.getElementById("assetList");
  return Boolean(list && list.getClientRects().length > 0);
}

function checkResourcePicker() {
  const visible = resourcePickerIsOpen();
  if (visible && !pickerWasVisible) void syncLiveLibrary(true);
  pickerWasVisible = visible;
}

void syncLiveLibrary(true);
window.addEventListener("load", () => void syncLiveLibrary(true), { once: true });
document.addEventListener("click", () => window.setTimeout(checkResourcePicker, 0), true);
document.addEventListener("keydown", () => window.setTimeout(checkResourcePicker, 0), true);
