import type { ImageGenerationConfig } from "./image-generation-config";
import type { MotionVideoGenerationConfig } from "./video-generation-config";

export type GenerationKind = "image" | "video_replicate" | "video_animate";

export type GenerationPreflightIssue = {
  code: string;
  message: string;
  assetId?: string;
  sourceId?: string;
};

export type GenerationReferenceSnapshot = {
  sourceId: string;
  sourceKind: string;
  role: string;
  assetId: string | null;
  text: string | null;
  name: string;
  mediaKind: "image" | "video" | null;
  mimeType: string | null;
  sizeBytes: number | null;
  durationSeconds: number | null;
};

export type GenerationPromptMentionSnapshot = {
  token: string;
  label: string;
  sourceId: string;
  sourceKind: string;
  role: string;
  assetId: string | null;
};

export type GenerationDnaSnapshot = {
  profileId: "maju";
  traits: unknown;
  rules: string[];
  identityBoardAssetId: string | null;
  authorityAssetIds: {
    faceClose: string[];
    expressionAngle: string[];
    fullBody: string[];
    back: string[];
  };
};

export type GenerationPreflightSnapshot = {
  version: 1;
  id: string;
  projectId: string;
  sourceNodeId: string;
  kind: GenerationKind;
  prompt: string;
  promptMentions?: GenerationPromptMentionSnapshot[];
  controls: {
    composition: "free" | "preserve";
    clothes: "free" | "preserve";
    scene: "free" | "preserve";
    identity: "maju" | "free";
  };
  imageGenerationConfig?: ImageGenerationConfig;
  videoGenerationConfig?: MotionVideoGenerationConfig;
  references: GenerationReferenceSnapshot[];
  dna: GenerationDnaSnapshot | null;
  ready: boolean;
  issues: GenerationPreflightIssue[];
  provider: null;
  createdAt: string;
};
