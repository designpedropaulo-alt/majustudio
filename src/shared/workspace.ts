import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_MODELS,
  IMAGE_QUALITIES,
  IMAGE_RESOLUTIONS,
  type ImageAspectRatio,
  type ImageModel,
  type ImageQuality,
  type ImageResolution,
} from "./image-generation-config";
import {
  IMAGE_ANIMATION_ASPECT_RATIOS,
  IMAGE_ANIMATION_MODELS,
  defaultAnimationResolution,
  maxAnimationDuration,
  supportedAnimationResolutions,
  type ImageAnimationAspectRatio,
  type ImageAnimationModel,
  type ImageAnimationMovement,
  type ImageAnimationResolution,
} from "./image-animation-config";
import {
  MOTION_CHARACTER_ORIENTATIONS,
  MOTION_VIDEO_RESOLUTIONS,
  type MotionCharacterOrientation,
  type MotionVideoResolution,
} from "./video-generation-config";

export type WorkspaceMode = "image" | "video";
export type WorkspaceRatio = ImageAspectRatio;
export type WorkspaceResolution = ImageResolution;
export type WorkspaceVideoResolution = ImageAnimationResolution;
export type WorkspaceVideoMovement = ImageAnimationMovement;

export type WorkspaceImageSettings = {
  model: ImageModel;
  quality: ImageQuality;
};

export type WorkspaceVideoSettings = {
  model: ImageAnimationModel;
  resolution: ImageAnimationResolution;
  durationSeconds: number;
  movement: ImageAnimationMovement;
  aspectRatio: ImageAnimationAspectRatio;
  motionResolution: MotionVideoResolution;
  characterOrientation: MotionCharacterOrientation;
};

export type WorkspaceSettings = {
  mode: WorkspaceMode;
  ratio: WorkspaceRatio;
  resolution: WorkspaceResolution;
  quantity: 1 | 2 | 3 | 4;
  image: WorkspaceImageSettings;
  video: WorkspaceVideoSettings;
};

export type WorkspaceViewport = {
  x: number;
  y: number;
  zoom: number;
};

export type WorkspaceAssetNode = {
  id: string;
  type: "asset";
  x: number;
  y: number;
  assetId: string;
  name: string;
  mediaKind: "image" | "video";
  durationSeconds: number | null;
};

export type WorkspaceUploadNode = {
  id: string;
  type: "upload";
  x: number;
  y: number;
  assetId: string | null;
  name: string;
  mediaKind: "image" | "video" | null;
  durationSeconds: number | null;
};

export type WorkspaceTextNode = {
  id: string;
  type: "text";
  x: number;
  y: number;
  text: string;
};

export type WorkspaceReferenceGroupNode = {
  id: string;
  type: "references";
  x: number;
  y: number;
  name: string;
  memberNodeIds: string[];
};

export type WorkspaceDnaNode = {
  id: string;
  type: "dna";
  x: number;
  y: number;
  profileId: "maju";
  name: "MAJU";
  identityBoardAssetId: string | null;
};

export type WorkspaceFrameNode = {
  id: string;
  type: "frame";
  x: number;
  y: number;
  sourceAssetId: string | null;
  frameAssetId: string | null;
  sourceName: string;
  name: string;
  mediaKind: "image";
  timestampSeconds: number | null;
  status: "empty" | "analyzing" | "ready" | "failed";
};

export type WorkspaceUpscaleNode = {
  id: string;
  type: "upscale";
  x: number;
  y: number;
  sourceAssetId: string | null;
  outputAssetId: string | null;
  name: string;
  mediaKind: "image";
  scale: 2 | 4;
  sourceWidth: number | null;
  sourceHeight: number | null;
  outputWidth: number | null;
  outputHeight: number | null;
  status: "empty" | "ready" | "processing" | "done" | "failed";
};

export type WorkspaceTikTokNode = {
  id: string;
  type: "tiktok";
  x: number;
  y: number;
  url: string;
  audioMode: "with_audio" | "without_audio";
  assetId: string | null;
  name: string;
  mediaKind: "video";
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  status: "empty" | "resolving" | "processing" | "ready" | "failed";
};

export type WorkspaceGenerationNode = {
  id: string;
  type: "generation";
  x: number;
  y: number;
  prompt: string;
  generationKind: "image" | "video";
  status: "draft" | "queued" | "running" | "succeeded" | "failed";
  jobIds: string[];
  errorCode: string | null;
};

export type WorkspaceResultNode = {
  id: string;
  type: "result";
  x: number;
  y: number;
  resultId: string;
  libraryAssetId: string;
  name: string;
  mediaKind: "image" | "video";
  durationSeconds: number | null;
  jobId: string;
};

export type WorkspaceNode =
  | WorkspaceAssetNode
  | WorkspaceUploadNode
  | WorkspaceTextNode
  | WorkspaceReferenceGroupNode
  | WorkspaceDnaNode
  | WorkspaceFrameNode
  | WorkspaceUpscaleNode
  | WorkspaceTikTokNode
  | WorkspaceGenerationNode
  | WorkspaceResultNode;

export type WorkspaceEdgeRole = "reference" | "identity" | "result";

export type WorkspaceEdge = {
  id: string;
  source: string;
  target: string;
  role: WorkspaceEdgeRole;
};

export type WorkspaceSnapshot = {
  version: 1;
  prompt: string;
  settings: WorkspaceSettings;
  viewport: WorkspaceViewport;
  nodes: WorkspaceNode[];
  edges: WorkspaceEdge[];
};

export const EMPTY_WORKSPACE_SNAPSHOT: WorkspaceSnapshot = {
  version: 1,
  prompt: "",
  settings: {
    mode: "image",
    ratio: "1:1",
    resolution: "2K",
    quantity: 3,
    image: {
      model: "gpt-image-2.5-flare",
      quality: "medium",
    },
    video: {
      model: "kling-3.0-turbo/standard",
      resolution: "720p",
      durationSeconds: 5,
      movement: "natural",
      aspectRatio: "auto",
      motionResolution: "720p",
      characterOrientation: "video",
    },
  },
  viewport: { x: 0, y: 0, zoom: 1 },
  nodes: [],
  edges: [],
};

const RATIOS = new Set<WorkspaceRatio>(IMAGE_ASPECT_RATIOS);
const RESOLUTIONS = new Set<WorkspaceResolution>(IMAGE_RESOLUTIONS);
const VIDEO_RESOLUTIONS = new Set<WorkspaceVideoResolution>(["480p", "720p", "1080p"]);
const VIDEO_MOVEMENTS = new Set<WorkspaceVideoMovement>(["subtle", "natural", "dynamic"]);
const EDGE_ROLES = new Set<WorkspaceEdgeRole>(["reference", "identity", "result"]);

function cleanId(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized && normalized.length <= 120 ? normalized : null;
}

function cleanName(value: unknown, max = 120) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized && normalized.length <= max ? normalized : null;
}

function finiteCoordinate(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 100000 ? value : null;
}

export function normalizeWorkspaceSnapshot(value: unknown): WorkspaceSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  if (source.version !== 1) return null;

  const prompt = typeof source.prompt === "string" && source.prompt.length <= 12000 ? source.prompt : null;
  if (prompt === null) return null;

  const rawSettings = source.settings;
  if (!rawSettings || typeof rawSettings !== "object") return null;
  const settingsSource = rawSettings as Record<string, unknown>;
  const mode = settingsSource.mode === "image" || settingsSource.mode === "video" ? settingsSource.mode : null;
  const ratio = typeof settingsSource.ratio === "string" && RATIOS.has(settingsSource.ratio as WorkspaceRatio)
    ? settingsSource.ratio as WorkspaceRatio
    : null;
  const resolution = typeof settingsSource.resolution === "string" && RESOLUTIONS.has(settingsSource.resolution as WorkspaceResolution)
    ? settingsSource.resolution as WorkspaceResolution
    : null;
  const quantity = settingsSource.quantity === 1 || settingsSource.quantity === 2 || settingsSource.quantity === 3 || settingsSource.quantity === 4
    ? settingsSource.quantity
    : null;
  if (!mode || !ratio || !resolution || !quantity) return null;
  const normalizedResolution: WorkspaceResolution = ratio === "auto" ? "1K" : resolution;

  const rawImage = settingsSource.image;
  const imageSource = rawImage && typeof rawImage === "object" ? rawImage as Record<string, unknown> : {};
  const imageModel = IMAGE_MODELS.includes(imageSource.model as ImageModel)
    ? imageSource.model as ImageModel
    : "gpt-image-2.5-flare";
  const imageQuality = IMAGE_QUALITIES.includes(imageSource.quality as ImageQuality)
    ? imageSource.quality as ImageQuality
    : "medium";

  const rawVideo = settingsSource.video;
  const videoSource = rawVideo && typeof rawVideo === "object" ? rawVideo as Record<string, unknown> : {};
  const videoModel = IMAGE_ANIMATION_MODELS.includes(videoSource.model as ImageAnimationModel)
    ? videoSource.model as ImageAnimationModel
    : videoSource.resolution === "1080p"
      ? "kling-3.0-turbo/pro"
      : "kling-3.0-turbo/standard";
  const requestedVideoResolution = typeof videoSource.resolution === "string" && VIDEO_RESOLUTIONS.has(videoSource.resolution as WorkspaceVideoResolution)
    ? videoSource.resolution as WorkspaceVideoResolution
    : defaultAnimationResolution(videoModel);
  const videoResolution = supportedAnimationResolutions(videoModel).includes(requestedVideoResolution)
    ? requestedVideoResolution
    : defaultAnimationResolution(videoModel);
  const minDuration = videoModel.startsWith("seedance-") ? 4 : 3;
  const maxDuration = maxAnimationDuration(videoModel);
  const rawDuration = typeof videoSource.durationSeconds === "number" && Number.isFinite(videoSource.durationSeconds)
    ? Math.round(videoSource.durationSeconds)
    : 5;
  const videoDurationSeconds = Math.min(maxDuration, Math.max(minDuration, rawDuration));
  const videoMovement = typeof videoSource.movement === "string" && VIDEO_MOVEMENTS.has(videoSource.movement as WorkspaceVideoMovement)
    ? videoSource.movement as WorkspaceVideoMovement
    : "natural";
  const videoAspectRatio = IMAGE_ANIMATION_ASPECT_RATIOS.includes(videoSource.aspectRatio as ImageAnimationAspectRatio)
    ? videoSource.aspectRatio as ImageAnimationAspectRatio
    : "auto";
  const motionResolution = MOTION_VIDEO_RESOLUTIONS.includes(videoSource.motionResolution as MotionVideoResolution)
    ? videoSource.motionResolution as MotionVideoResolution
    : (videoResolution === "1080p" ? "1080p" : "720p");
  const characterOrientation = MOTION_CHARACTER_ORIENTATIONS.includes(videoSource.characterOrientation as MotionCharacterOrientation)
    ? videoSource.characterOrientation as MotionCharacterOrientation
    : "video";

  const rawViewport = source.viewport;
  if (!rawViewport || typeof rawViewport !== "object") return null;
  const viewportSource = rawViewport as Record<string, unknown>;
  const x = finiteCoordinate(viewportSource.x);
  const y = finiteCoordinate(viewportSource.y);
  const zoom = typeof viewportSource.zoom === "number" && Number.isFinite(viewportSource.zoom) && viewportSource.zoom >= .25 && viewportSource.zoom <= 2
    ? viewportSource.zoom
    : null;
  if (x === null || y === null || zoom === null) return null;

  if (!Array.isArray(source.nodes) || source.nodes.length > 240) return null;
  const nodes: WorkspaceNode[] = [];
  const ids = new Set<string>();

  for (const rawNode of source.nodes) {
    if (!rawNode || typeof rawNode !== "object") return null;
    const nodeSource = rawNode as Record<string, unknown>;
    const id = cleanId(nodeSource.id);
    const nodeX = finiteCoordinate(nodeSource.x);
    const nodeY = finiteCoordinate(nodeSource.y);
    if (!id || ids.has(id) || nodeX === null || nodeY === null) return null;
    ids.add(id);

    if (nodeSource.type === "asset") {
      const assetId = cleanId(nodeSource.assetId);
      const name = cleanName(nodeSource.name);
      const mediaKind = nodeSource.mediaKind === "image" || nodeSource.mediaKind === "video" ? nodeSource.mediaKind : null;
      const durationSeconds = nodeSource.durationSeconds === null || nodeSource.durationSeconds === undefined
        ? null
        : typeof nodeSource.durationSeconds === "number" && Number.isFinite(nodeSource.durationSeconds) && nodeSource.durationSeconds >= 0
          ? nodeSource.durationSeconds
          : null;
      if (!assetId || !name || !mediaKind) return null;
      nodes.push({ id, type: "asset", x: nodeX, y: nodeY, assetId, name, mediaKind, durationSeconds });
      continue;
    }

    if (nodeSource.type === "upload") {
      const assetId = nodeSource.assetId === null ? null : cleanId(nodeSource.assetId);
      const name = cleanName(nodeSource.name) ?? "Upload";
      const mediaKind = nodeSource.mediaKind === null
        ? null
        : nodeSource.mediaKind === "image" || nodeSource.mediaKind === "video"
          ? nodeSource.mediaKind
          : null;
      const durationSeconds = nodeSource.durationSeconds === null || nodeSource.durationSeconds === undefined
        ? null
        : typeof nodeSource.durationSeconds === "number" && Number.isFinite(nodeSource.durationSeconds) && nodeSource.durationSeconds >= 0
          ? nodeSource.durationSeconds
          : null;
      if (nodeSource.assetId !== null && !assetId) return null;
      if (nodeSource.mediaKind !== null && !mediaKind) return null;
      nodes.push({ id, type: "upload", x: nodeX, y: nodeY, assetId, name, mediaKind, durationSeconds });
      continue;
    }

    if (nodeSource.type === "text") {
      if (typeof nodeSource.text !== "string" || nodeSource.text.length > 12000) return null;
      nodes.push({ id, type: "text", x: nodeX, y: nodeY, text: nodeSource.text });
      continue;
    }

    if (nodeSource.type === "references") {
      const name = cleanName(nodeSource.name) ?? "Várias Referências";
      if (!Array.isArray(nodeSource.memberNodeIds) || nodeSource.memberNodeIds.length > 10) return null;
      const memberNodeIds: string[] = [];
      for (const rawMemberId of nodeSource.memberNodeIds) {
        const memberId = cleanId(rawMemberId);
        if (!memberId || memberNodeIds.includes(memberId)) return null;
        memberNodeIds.push(memberId);
      }
      nodes.push({ id, type: "references", x: nodeX, y: nodeY, name, memberNodeIds });
      continue;
    }

    if (nodeSource.type === "dna") {
      if (nodeSource.profileId !== "maju" || nodeSource.name !== "MAJU") return null;
      const board = nodeSource.identityBoardAssetId === null ? null : cleanId(nodeSource.identityBoardAssetId);
      if (nodeSource.identityBoardAssetId !== null && !board) return null;
      nodes.push({
        id,
        type: "dna",
        x: nodeX,
        y: nodeY,
        profileId: "maju",
        name: "MAJU",
        identityBoardAssetId: board,
      });
      continue;
    }

    if (nodeSource.type === "frame") {
      const sourceAssetId = nodeSource.sourceAssetId === null ? null : cleanId(nodeSource.sourceAssetId);
      const frameAssetId = nodeSource.frameAssetId === null ? null : cleanId(nodeSource.frameAssetId);
      const sourceName = cleanName(nodeSource.sourceName) ?? "Frame";
      const name = cleanName(nodeSource.name) ?? sourceName;
      const timestampSeconds = nodeSource.timestampSeconds === null || nodeSource.timestampSeconds === undefined
        ? null
        : typeof nodeSource.timestampSeconds === "number" && Number.isFinite(nodeSource.timestampSeconds) && nodeSource.timestampSeconds >= 0
          ? nodeSource.timestampSeconds
          : null;
      const status = nodeSource.status === "empty" || nodeSource.status === "analyzing" || nodeSource.status === "ready" || nodeSource.status === "failed"
        ? nodeSource.status
        : null;
      if (nodeSource.sourceAssetId !== null && !sourceAssetId) return null;
      if (nodeSource.frameAssetId !== null && !frameAssetId) return null;
      if (!status) return null;
      nodes.push({
        id,
        type: "frame",
        x: nodeX,
        y: nodeY,
        sourceAssetId,
        frameAssetId,
        sourceName,
        name,
        mediaKind: "image",
        timestampSeconds,
        status,
      });
      continue;
    }

    if (nodeSource.type === "upscale") {
      const sourceAssetId = nodeSource.sourceAssetId === null ? null : cleanId(nodeSource.sourceAssetId);
      const outputAssetId = nodeSource.outputAssetId === null ? null : cleanId(nodeSource.outputAssetId);
      const name = cleanName(nodeSource.name) ?? "Upscale";
      const scale = nodeSource.scale === 4 ? 4 : 2;
      const sourceWidth = nodeSource.sourceWidth === null || nodeSource.sourceWidth === undefined
        ? null
        : typeof nodeSource.sourceWidth === "number" && Number.isFinite(nodeSource.sourceWidth) && nodeSource.sourceWidth > 0
          ? Math.round(nodeSource.sourceWidth)
          : null;
      const sourceHeight = nodeSource.sourceHeight === null || nodeSource.sourceHeight === undefined
        ? null
        : typeof nodeSource.sourceHeight === "number" && Number.isFinite(nodeSource.sourceHeight) && nodeSource.sourceHeight > 0
          ? Math.round(nodeSource.sourceHeight)
          : null;
      const outputWidth = nodeSource.outputWidth === null || nodeSource.outputWidth === undefined
        ? null
        : typeof nodeSource.outputWidth === "number" && Number.isFinite(nodeSource.outputWidth) && nodeSource.outputWidth > 0
          ? Math.round(nodeSource.outputWidth)
          : null;
      const outputHeight = nodeSource.outputHeight === null || nodeSource.outputHeight === undefined
        ? null
        : typeof nodeSource.outputHeight === "number" && Number.isFinite(nodeSource.outputHeight) && nodeSource.outputHeight > 0
          ? Math.round(nodeSource.outputHeight)
          : null;
      const status = nodeSource.status === "empty" || nodeSource.status === "ready" || nodeSource.status === "processing" || nodeSource.status === "done" || nodeSource.status === "failed"
        ? nodeSource.status
        : null;
      if (nodeSource.sourceAssetId !== null && !sourceAssetId) return null;
      if (nodeSource.outputAssetId !== null && !outputAssetId) return null;
      if (!status) return null;
      nodes.push({
        id,
        type: "upscale",
        x: nodeX,
        y: nodeY,
        sourceAssetId,
        outputAssetId,
        name,
        mediaKind: "image",
        scale,
        sourceWidth,
        sourceHeight,
        outputWidth,
        outputHeight,
        status,
      });
      continue;
    }

    if (nodeSource.type === "tiktok") {
      const url = typeof nodeSource.url === "string" && nodeSource.url.length <= 800 ? nodeSource.url : null;
      const audioMode = nodeSource.audioMode === "with_audio" || nodeSource.audioMode === "without_audio" ? nodeSource.audioMode : null;
      const assetId = nodeSource.assetId === null ? null : cleanId(nodeSource.assetId);
      const name = cleanName(nodeSource.name) ?? "TikTok";
      const durationSeconds = nodeSource.durationSeconds === null || nodeSource.durationSeconds === undefined
        ? null
        : typeof nodeSource.durationSeconds === "number" && Number.isFinite(nodeSource.durationSeconds) && nodeSource.durationSeconds >= 0
          ? nodeSource.durationSeconds
          : null;
      const width = nodeSource.width === null || nodeSource.width === undefined
        ? null
        : typeof nodeSource.width === "number" && Number.isFinite(nodeSource.width) && nodeSource.width > 0
          ? Math.round(nodeSource.width)
          : null;
      const height = nodeSource.height === null || nodeSource.height === undefined
        ? null
        : typeof nodeSource.height === "number" && Number.isFinite(nodeSource.height) && nodeSource.height > 0
          ? Math.round(nodeSource.height)
          : null;
      const status = nodeSource.status === "empty" || nodeSource.status === "resolving" || nodeSource.status === "processing" || nodeSource.status === "ready" || nodeSource.status === "failed"
        ? nodeSource.status
        : null;
      if (url === null || !audioMode || !status) return null;
      if (nodeSource.assetId !== null && !assetId) return null;
      nodes.push({
        id,
        type: "tiktok",
        x: nodeX,
        y: nodeY,
        url,
        audioMode,
        assetId,
        name,
        mediaKind: "video",
        durationSeconds,
        width,
        height,
        status,
      });
      continue;
    }

    if (nodeSource.type === "generation") {
      const generationPrompt = typeof nodeSource.prompt === "string" && nodeSource.prompt.length <= 12000 ? nodeSource.prompt : null;
      const generationKind = nodeSource.generationKind === "video" ? "video" : "image";
      const status = nodeSource.status === "draft" || nodeSource.status === "queued" || nodeSource.status === "running" || nodeSource.status === "succeeded" || nodeSource.status === "failed"
        ? nodeSource.status
        : null;
      const rawJobIds = Array.isArray(nodeSource.jobIds) ? nodeSource.jobIds : [];
      if (rawJobIds.length > 4) return null;
      const jobIds: string[] = [];
      for (const rawJobId of rawJobIds) {
        const jobId = cleanId(rawJobId);
        if (!jobId || jobIds.includes(jobId)) return null;
        jobIds.push(jobId);
      }
      const errorCode = nodeSource.errorCode === null ? null : cleanName(nodeSource.errorCode, 300);
      if (generationPrompt === null || !status || (nodeSource.errorCode !== null && !errorCode)) return null;
      nodes.push({ id, type: "generation", x: nodeX, y: nodeY, prompt: generationPrompt, generationKind, status, jobIds, errorCode });
      continue;
    }

    if (nodeSource.type === "result") {
      const resultId = cleanId(nodeSource.resultId);
      const libraryAssetId = cleanId(nodeSource.libraryAssetId);
      const name = cleanName(nodeSource.name);
      const jobId = cleanId(nodeSource.jobId);
      const mediaKind = nodeSource.mediaKind === "image" || nodeSource.mediaKind === "video" ? nodeSource.mediaKind : null;
      const durationSeconds = nodeSource.durationSeconds === null || nodeSource.durationSeconds === undefined
        ? null
        : typeof nodeSource.durationSeconds === "number" && Number.isFinite(nodeSource.durationSeconds) && nodeSource.durationSeconds >= 0
          ? nodeSource.durationSeconds
          : null;
      if (!resultId || !libraryAssetId || !name || !jobId || !mediaKind) return null;
      nodes.push({
        id,
        type: "result",
        x: nodeX,
        y: nodeY,
        resultId,
        libraryAssetId,
        name,
        mediaKind,
        durationSeconds,
        jobId,
      });
      continue;
    }

    return null;
  }

  const validNodeIds = new Set(nodes.map((node) => node.id));
  for (const node of nodes) {
    if (node.type !== "references") continue;
    node.memberNodeIds = node.memberNodeIds.filter((memberId) => validNodeIds.has(memberId) && memberId !== node.id);
  }

  const rawEdges = source.edges === undefined ? [] : source.edges;
  if (!Array.isArray(rawEdges) || rawEdges.length > 500) return null;
  const edges: WorkspaceEdge[] = [];
  const edgeIds = new Set<string>();
  for (const rawEdge of rawEdges) {
    if (!rawEdge || typeof rawEdge !== "object") return null;
    const edgeSource = rawEdge as Record<string, unknown>;
    const id = cleanId(edgeSource.id);
    const edgeSourceId = cleanId(edgeSource.source);
    const target = cleanId(edgeSource.target);
    const role = typeof edgeSource.role === "string" && EDGE_ROLES.has(edgeSource.role as WorkspaceEdgeRole)
      ? edgeSource.role as WorkspaceEdgeRole
      : null;
    if (!id || edgeIds.has(id) || !edgeSourceId || !target || !role || !ids.has(edgeSourceId) || !ids.has(target)) return null;
    edgeIds.add(id);
    edges.push({ id, source: edgeSourceId, target, role });
  }

  return {
    version: 1,
    prompt,
    settings: {
      mode,
      ratio,
      resolution: normalizedResolution,
      quantity,
      image: {
        model: imageModel,
        quality: imageQuality,
      },
      video: {
        model: videoModel,
        resolution: videoResolution,
        durationSeconds: videoDurationSeconds,
        movement: videoMovement,
        aspectRatio: videoAspectRatio,
        motionResolution,
        characterOrientation,
      },
    },
    viewport: { x, y, zoom },
    nodes,
    edges,
  };
}
