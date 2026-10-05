import type { DnaProfile } from "../../../shared/dna";
import type { LibraryAsset, LibrarySourceType } from "../../../shared/library";
import type { CroquiAsset, CroquiResourceCategory } from "./dom-adapter";

export type V42GenerationResultResource = {
  id: string;
  projectId: string;
  projectName?: string;
  mediaKind: "image" | "video";
  mimeType: string;
  createdAt: string;
  favorite?: boolean;
  url: string;
};

export type V42ReferenceResource = {
  id: string;
  name: string;
  assets: Array<{
    id: string;
    name: string;
    kind: string;
    mimeType: string;
    createdAt: string;
    url: string;
  }>;
};

export type V42ResourceBundle = {
  assets: LibraryAsset[];
  dna: DnaProfile;
  results: V42GenerationResultResource[];
  references: V42ReferenceResource[];
};

function mediaKindFromLibrary(asset: LibraryAsset): "image" | "video" | null {
  if (asset.kind === "identity") return "image";
  if (asset.kind === "video" || asset.mimeType.startsWith("video/")) return "video";
  if (asset.kind === "generated_image" || asset.kind === "prepared" || asset.mimeType.startsWith("image/")) return "image";
  return null;
}

function originFor(sourceType: LibrarySourceType) {
  if (sourceType === "generated") return "Resultado gerado";
  if (sourceType === "upload") return "Upload";
  if (sourceType === "prepared") return "Referência preparada";
  return "Biblioteca";
}

function categoriesForLibrary(asset: LibraryAsset, mediaKind: "image" | "video"): CroquiResourceCategory[] {
  const categories = new Set<CroquiResourceCategory>();
  categories.add(mediaKind === "video" ? "videos" : "imagens");
  if (asset.sourceType === "upload") categories.add("uploads");
  if (asset.sourceType === "generated" || asset.kind === "generated_image") categories.add("resultados");
  if (asset.sourceType === "prepared" || asset.kind === "prepared") categories.add("referencias");
  return [...categories];
}

function cssClass(sourceType: LibrarySourceType, mediaKind: "image" | "video") {
  if (sourceType === "generated") return "result";
  if (sourceType === "upload") return "upload";
  if (sourceType === "prepared") return "ref";
  return mediaKind === "video" ? "video" : "";
}

function mergeCategory(item: CroquiAsset, category: CroquiResourceCategory, origin?: string) {
  if (!item.cats.includes(category)) item.cats.push(category);
  if (origin && !item.referenceOrigins?.includes(origin)) {
    item.referenceOrigins = [...(item.referenceOrigins ?? []), origin];
  }
}

export function buildCroquiResourceCatalog(resources: V42ResourceBundle): CroquiAsset[] {
  const items = new Map<string, CroquiAsset>();
  const currentResultIds = new Set(resources.results.map((result) => result.id));

  for (const asset of resources.assets) {
    if (asset.kind === "identity") continue;
    const mediaKind = mediaKindFromLibrary(asset);
    if (!mediaKind) continue;
    if (asset.sourceType === "generated" && asset.sourceRef && currentResultIds.has(asset.sourceRef)) continue;
    const cats = categoriesForLibrary(asset, mediaKind);
    items.set(`library:${asset.id}`, {
      id: `library:${asset.id}`,
      assetId: asset.id,
      name: asset.name,
      type: mediaKind,
      mediaKind,
      cat: cats[0],
      cats,
      origin: originFor(asset.sourceType),
      cls: cssClass(asset.sourceType, mediaKind),
      url: asset.url,
      source: "library",
      sourceType: asset.sourceType,
      createdAt: asset.createdAt,
      favorite: asset.favorite,
    });
  }

  for (const result of resources.results) {
    const cats: CroquiResourceCategory[] = [result.mediaKind === "video" ? "videos" : "imagens", "resultados"];
    items.set(`result:${result.id}`, {
      id: `result:${result.id}`,
      assetId: result.id,
      name: result.projectName ? `Resultado · ${result.projectName}` : "Resultado gerado",
      type: result.mediaKind,
      mediaKind: result.mediaKind,
      cat: cats[0],
      cats,
      origin: "Resultado gerado",
      cls: "result",
      url: result.url,
      source: "result",
      sourceType: "generated",
      createdAt: result.createdAt,
      favorite: result.favorite ?? false,
    });
  }

  const libraryByAssetId = new Map<string, CroquiAsset>();
  for (const item of items.values()) {
    if (item.source === "library" && item.assetId) libraryByAssetId.set(item.assetId, item);
  }
  for (const reference of resources.references) {
    for (const asset of reference.assets) {
      let item = libraryByAssetId.get(asset.id);
      if (!item) {
        const mediaKind = asset.mimeType.startsWith("video/") ? "video" : asset.mimeType.startsWith("image/") ? "image" : null;
        if (!mediaKind) continue;
        item = {
          id: `library:${asset.id}`,
          assetId: asset.id,
          name: asset.name,
          type: mediaKind,
          mediaKind,
          cat: mediaKind === "video" ? "videos" : "imagens",
          cats: [mediaKind === "video" ? "videos" : "imagens"],
          origin: "Referência",
          cls: "ref",
          url: asset.url,
          source: "library",
          sourceType: "prepared",
          createdAt: asset.createdAt,
          favorite: false,
        };
        items.set(item.id, item);
        libraryByAssetId.set(asset.id, item);
      }
      mergeCategory(item, "referencias", reference.name);
    }
  }

  const identityBoard = resources.dna.identityBoard;
  if (identityBoard) {
    items.set(`dna:${identityBoard.id}`, {
      id: `dna:${identityBoard.id}`,
      assetId: identityBoard.id,
      name: identityBoard.name || "DNA MAJU",
      type: "dna",
      mediaKind: "image",
      cat: "dna",
      cats: ["dna"],
      origin: "DNA MAJU",
      cls: "dna",
      url: identityBoard.url,
      source: "dna",
      sourceType: "identity",
      createdAt: identityBoard.createdAt,
      favorite: false,
    });
  }

  return [...items.values()].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}
