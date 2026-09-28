import type { GenerationKind, GenerationPreflightSnapshot } from "./generation";
import type { ImageGenerationConfig } from "./image-generation-config";

export type GenerationJobStatus = "queued" | "running" | "succeeded" | "failed";
export type GenerationCapability = "image.textToImage" | "image.imageToImage" | "image.multiReference" | "identity.reference" | "composition.reference";
export type GenerationRequest = {
  version: 1;
  projectId: string;
  preflightId: string;
  sourceNodeId: string;
  kind: GenerationKind;
  prompt: string;
  preflight: GenerationPreflightSnapshot;
  imageGenerationConfig?: ImageGenerationConfig;
};

export type ProviderReferenceImage = { assetId: string; role: string; name: string; mimeType: string; bytes: Uint8Array };
export type ProviderGenerationInputs = { references: ProviderReferenceImage[] };

export type GenerationJob = {
  id: string; projectId: string; preflightId: string; sourceNodeId: string; kind: GenerationKind;
  status: GenerationJobStatus; idempotencyKey: string; providerKey: string | null; errorCode: string | null;
  createdAt: string; startedAt: string | null; finishedAt: string | null;
};

export type GenerationResult = {
  id: string; jobId: string; projectId: string; sourceNodeId: string; resultNodeId: string; assetUrl: string;
  mimeType: string; sizeBytes: number; width: number | null; height: number | null; createdAt: string;
};

export type ProviderOutput = { bytes: Uint8Array; mimeType: "image/png"; width: number; height: number; metadata: Record<string, unknown> };
export interface ImageGenerationProvider { readonly key: string; readonly capabilities: readonly GenerationCapability[]; generate(request: GenerationRequest, inputs?: ProviderGenerationInputs): Promise<ProviderOutput>; }
