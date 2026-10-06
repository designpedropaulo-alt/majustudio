import type { DnaProfile } from "../../../shared/dna";
import type { LibraryAsset } from "../../../shared/library";
import type { CroquiAsset } from "./dom-adapter";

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
  dna: DnaProfile | null;
  results: V42GenerationResultResource[];
  references: V42ReferenceResource[];
};

/**
 * The Canvas picker is intentionally project-scoped.
 * It exposes only the current project's generation Results plus the single
 * canonical MAJU Identity Board. Global Library assets remain in the runtime
 * bundle for internal media metadata (for example uploaded video duration),
 * but they are not browseable from this picker.
 */
export function buildCroquiResourceCatalog(resources: V42ResourceBundle): CroquiAsset[] {
  const items: CroquiAsset[] = resources.results.map((result) => ({
    id: `result:${result.id}`,
    assetId: result.id,
    name: result.projectName ? `Resultado · ${result.projectName}` : "Resultado gerado",
    type: result.mediaKind,
    mediaKind: result.mediaKind,
    cat: "resultados",
    cats: ["resultados"],
    origin: "Resultado deste projeto",
    cls: "result",
    url: result.url,
    source: "result",
    sourceType: "generated",
    createdAt: result.createdAt,
    favorite: result.favorite ?? false,
  }));

  const identityBoard = resources.dna?.identityBoard;
  if (identityBoard) {
    items.push({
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

  return items.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}
