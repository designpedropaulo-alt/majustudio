import type { GenerationKind, GenerationPreflightSnapshot } from "./generation";
import type { ImageGenerationConfig } from "./image-generation-config";
import type { MotionVideoGenerationConfig } from "./video-generation-config";

export type GenerationJobStatus = "queued" | "running" | "succeeded" | "failed";
export type GenerationCapability =
  | "image.textToImage"
  | "image.imageToImage"
  | "image.multiReference"
  | "identity.reference"
  | "composition.reference"
  | "video.motionTransfer";

export type GenerationRequest = {
  version: 1;
  projectId: string;
  preflightId: string;
  sourceNodeId: string;
  kind: GenerationKind;
  prompt: string;
  preflight: GenerationPreflightSnapshot;
  imageGenerationConfig?: ImageGenerationConfig;
  videoGenerationConfig?: MotionVideoGenerationConfig;
};

export type ProviderReferenceImage = { assetId: string; role: string; name: string; mimeType: string; bytes: Uint8Array };
export type ProviderGenerationInputs = { references: ProviderReferenceImage[] };
export type ProviderVideoInput = { assetId: string; role: string; name: string; mimeType: string; bytes: Uint8Array; durationSeconds: number | null };
export type ProviderMotionTransferInputs = { anchor: ProviderReferenceImage; sourceVideo: ProviderVideoInput };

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
export type VideoProviderOutput = { bytes: Uint8Array; mimeType: "video/mp4"; durationSeconds: number | null; metadata: Record<string, unknown> };

export interface ImageGenerationProvider {
  readonly key: string;
  readonly capabilities: readonly GenerationCapability[];
  generate(request: GenerationRequest, inputs?: ProviderGenerationInputs): Promise<ProviderOutput>;
}

export interface MotionTransferProvider {
  readonly key: string;
  readonly capabilities: readonly GenerationCapability[];
  generate(request: GenerationRequest, inputs: ProviderMotionTransferInputs): Promise<VideoProviderOutput>;
}
