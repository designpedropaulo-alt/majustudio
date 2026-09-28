import type { GenerationKind, GenerationPreflightSnapshot } from "./generation";

export type GenerationJobStatus = "queued" | "running" | "succeeded" | "failed";
export type GenerationCapability = "image.textToImage" | "image.imageToImage" | "image.multiReference" | "identity.reference" | "composition.reference";
export type ImageModel = "gpt-image-2.5-flare" | "gpt-image-2.5-sunburst";
export type ImageQuality = "low" | "medium" | "high" | "xhigh" | "max";
export type ImageResolution = "1K" | "2K" | "4K";
export type ImageSize = "1:1" | "2:3" | "3:2";
export type ImageGenerationOptions = { model: ImageModel; quality: ImageQuality; resolution: ImageResolution; size: ImageSize; estimatedCredits: number };

export const DEFAULT_IMAGE_OPTIONS: ImageGenerationOptions = { model: "gpt-image-2.5-flare", quality: "medium", resolution: "1K", size: "1:1", estimatedCredits: 2.95 };
const CREDIT_TABLE: Record<ImageQuality, Record<ImageResolution, number>> = {
  low: { "1K": 1.31, "2K": 2.65, "4K": 2.47 },
  medium: { "1K": 2.95, "2K": 5.99, "4K": 5.81 },
  high: { "1K": 11.78, "2K": 23.94, "4K": 22.39 },
  xhigh: { "1K": 20.93, "2K": 42.55, "4K": 39.78 },
  max: { "1K": 47.11, "2K": 95.74, "4K": 89.51 },
};
export function estimatedImageCredits(quality: ImageQuality, resolution: ImageResolution) { return CREDIT_TABLE[quality][resolution]; }

export type GenerationRequest = {
  version: 1;
  projectId: string;
  preflightId: string;
  sourceNodeId: string;
  kind: GenerationKind;
  prompt: string;
  preflight: GenerationPreflightSnapshot;
  imageOptions?: ImageGenerationOptions;
};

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
export interface ImageGenerationProvider { readonly key: string; readonly capabilities: readonly GenerationCapability[]; generate(request: GenerationRequest): Promise<ProviderOutput>; }
