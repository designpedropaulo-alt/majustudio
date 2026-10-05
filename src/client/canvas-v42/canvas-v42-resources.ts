import type { CanvasBoard, CanvasEdge, CanvasEdgeRole, CanvasNode } from "../../shared/canvas";
import { DEFAULT_IMAGE_ANIMATION_CONFIG } from "../../shared/image-animation-config";
import { DEFAULT_IMAGE_GENERATION_CONFIG } from "../../shared/image-generation-config";
import type { DnaProfile } from "../../shared/dna";
import type { LibraryAsset } from "../../shared/library";
import type { V42GenerationResultResource, V42ReferenceResource, V42ResourceBundle } from "./croqui/resource-catalog";

export type V42ResourceAction = "reference" | "variation" | "animate";

type ResourceFetch = typeof fetch;

async function fetchJson<T>(request: ResourceFetch, url: string, errorCode: string): Promise<T> {
  const response = await request(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${errorCode}:${response.status}`);
  return response.json() as Promise<T>;
}

async function fetchOptionalJson<T>(request: ResourceFetch, url: string, fallback: T): Promise<T> {
  try {
    const response = await request(url, { cache: "no-store" });
    if (!response.ok) return fallback;
    return await response.json() as T;
  } catch {
    return fallback;
  }
}

export async function loadV42Resources(projectId = "", request: ResourceFetch = fetch): Promise<V42ResourceBundle> {
  const [library, dna] = await Promise.all([
    fetchJson<{ assets?: LibraryAsset[] }>(request, "/api/library", "v42_library_load_failed"),
    fetchJson<{ profile?: DnaProfile }>(request, "/api/dna/maju", "v42_dna_load_failed"),
  ]);
  if (!dna.profile) throw new Error("v42_dna_invalid_profile");

  const normalizedProjectId = projectId.trim();
  if (!normalizedProjectId) {
    return {
      assets: library.assets ?? [],
      dna: dna.profile,
      results: [],
      references: [],
    };
  }

  const [results, references] = await Promise.all([
    fetchOptionalJson<{ results?: V42GenerationResultResource[] }>(
      request,
      `/api/results?projectId=${encodeURIComponent(normalizedProjectId)}`,
      { results: [] },
    ),
    fetchOptionalJson<{ references?: V42ReferenceResource[] }>(
      request,
      "/api/references",
      { references: [] },
    ),
  ]);

  return {
    assets: library.assets ?? [],
    dna: dna.profile,
    results: results.results ?? [],
    references: references.references ?? [],
  };
}

export async function setV42Favorite(
  assetId: string,
  favorite: boolean,
  source: "library" | "result" = "library",
  request: ResourceFetch = fetch,
) {
  const path = source === "result"
    ? `/api/results/${encodeURIComponent(assetId)}/favorite`
    : `/api/library/${encodeURIComponent(assetId)}/favorite`;
  const response = await request(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ favorite }),
  });
  if (!response.ok) throw new Error(`v42_favorite_failed:${response.status}`);
}

export function downloadV42Media(assetUrl: string, id: string, mediaKind: "image" | "video" = "image") {
  const link = document.createElement("a");
  link.href = assetUrl;
  link.download = `maju-${id}.${mediaKind === "video" ? "mp4" : "png"}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function makeTarget(kind: "image" | "video_animate", x: number, y: number): CanvasNode {
  return {
    id: crypto.randomUUID(),
    kind,
    x,
    y,
    title: kind === "image" ? "Imagem" : "Vídeo",
    text: "",
    composition: "free",
    clothes: "free",
    scene: "free",
    identity: "maju",
    imageGenerationConfig: kind === "image" ? { ...DEFAULT_IMAGE_GENERATION_CONFIG } : undefined,
    imageAnimationConfig: kind === "video_animate" ? { ...DEFAULT_IMAGE_ANIMATION_CONFIG } : undefined,
    videoEngine: kind === "video_animate" ? "kling" : undefined,
    videoDurationSeconds: kind === "video_animate" ? 5 : undefined,
  };
}

export function applyV42ResultAction(input: {
  board: CanvasBoard;
  resultId: string;
  action: V42ResourceAction;
}): { board: CanvasBoard; targetId: string } {
  const source = input.board.nodes.find((node) => node.id === input.resultId);
  if (!source?.assetId || !source.assetUrl) throw new Error("v42_result_asset_required");

  const kind = input.action === "animate" ? "video_animate" as const : "image" as const;
  const offsetY = input.action === "variation" ? 90 : input.action === "animate" ? 180 : 0;
  const target = makeTarget(kind, source.x + 300, source.y + offsetY);
  if (kind === "image") {
    target.imageGenerationConfig = source.imageGenerationConfig
      ? { ...source.imageGenerationConfig }
      : { ...DEFAULT_IMAGE_GENERATION_CONFIG };
    if (input.action === "variation") {
      target.text = "Crie uma variação desta imagem mantendo a identidade e a coerência visual. Ajuste somente o que eu descrever abaixo.";
      target.composition = "preserve";
      target.clothes = "preserve";
      target.scene = "preserve";
    }
  }

  const role: CanvasEdgeRole = kind === "video_animate" ? "anchor" : "reference";
  const nextEdges: CanvasEdge[] = [{ id: crypto.randomUUID(), source: source.id, target: target.id, role }];
  const originId = input.board.edges.find((edge) => edge.target === source.id && edge.role === "result")?.source;
  const identitySourceId = originId
    ? input.board.edges.find((edge) => edge.target === originId && edge.role === "identity")?.source
    : undefined;
  if (identitySourceId && kind === "image") {
    nextEdges.push({ id: crypto.randomUUID(), source: identitySourceId, target: target.id, role: "identity" });
  }

  return {
    board: {
      ...input.board,
      nodes: [...input.board.nodes, target],
      edges: [...input.board.edges, ...nextEdges],
    },
    targetId: target.id,
  };
}
