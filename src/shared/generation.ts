import type { CanvasEdgeRole, CanvasImageMode, CanvasNodeKind } from "./canvas";
import type { ImageGenerationConfig } from "./image-generation-config";
import type { MotionVideoGenerationConfig } from "./video-generation-config";

export type GenerationKind = "image" | "video_replicate" | "video_animate";

export type GenerationPreflightIssue = {
  code: string;
  message: string;
  assetId?: string;
  nodeId?: string;
};

export type GenerationReferenceSnapshot = {
  sourceNodeId: string;
  sourceKind: CanvasNodeKind;
  role: CanvasEdgeRole;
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
  sourceNodeId: string;
  sourceKind: CanvasNodeKind;
  role: CanvasEdgeRole;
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
    composition: Exclude<CanvasImageMode, "replace">;
    clothes: CanvasImageMode;
    scene: CanvasImageMode;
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
