import {
  defaultAnimationResolution,
  maxAnimationDuration,
  type ImageAnimationAspectRatio,
  type ImageAnimationModel,
} from "../shared/image-animation-config";
import type { ImageModel, ImageQuality } from "../shared/image-generation-config";
import type { MotionCharacterOrientation, MotionVideoResolution } from "../shared/video-generation-config";
import {
  EMPTY_WORKSPACE_SNAPSHOT,
  type WorkspaceAssetNode,
  type WorkspaceDnaNode,
  type WorkspaceEdge,
  type WorkspaceGenerationNode,
  type WorkspaceFrameNode,
  type WorkspaceUpscaleNode,
  type WorkspaceTikTokNode,
  type WorkspaceReferenceGroupNode,
  type WorkspaceTextNode,
  type WorkspaceUploadNode,
  type WorkspaceMode,
  type WorkspaceNode,
  type WorkspaceRatio,
  type WorkspaceResolution,
  type WorkspaceResultNode,
  type WorkspaceSettings,
  type WorkspaceSnapshot,
  type WorkspaceVideoMovement,
  type WorkspaceVideoResolution,
} from "../shared/workspace";

export type CanvasMode = WorkspaceMode;
export type CanvasRatio = WorkspaceRatio;
export type CanvasResolution = WorkspaceResolution;
export type CanvasSettings = WorkspaceSettings;
export type CanvasWorkspaceState = WorkspaceSnapshot;

export type CanvasWorkspaceAction =
  | { type: "load"; value: WorkspaceSnapshot }
  | { type: "prompt"; value: string }
  | { type: "mode"; value: CanvasMode }
  | { type: "ratio"; value: CanvasRatio }
  | { type: "resolution"; value: CanvasResolution }
  | { type: "quantity"; value: 1 | 2 | 3 | 4 }
  | { type: "imageModel"; value: ImageModel }
  | { type: "imageQuality"; value: ImageQuality }
  | { type: "videoModel"; value: ImageAnimationModel }
  | { type: "videoResolution"; value: WorkspaceVideoResolution }
  | { type: "videoDuration"; value: number }
  | { type: "videoMovement"; value: WorkspaceVideoMovement }
  | { type: "videoAspectRatio"; value: ImageAnimationAspectRatio }
  | { type: "motionResolution"; value: MotionVideoResolution }
  | { type: "motionOrientation"; value: MotionCharacterOrientation }
  | { type: "zoom"; value: number }
  | { type: "setViewport"; x: number; y: number }
  | { type: "resetViewport" }
  | { type: "addAssetNode"; value: WorkspaceAssetNode }
  | { type: "addUploadNode"; value: WorkspaceUploadNode }
  | { type: "patchUploadNode"; id: string; patch: Partial<Pick<WorkspaceUploadNode, "assetId" | "name" | "mediaKind" | "durationSeconds">> }
  | { type: "addTextNode"; value: WorkspaceTextNode }
  | { type: "patchTextNode"; id: string; text: string }
  | { type: "addReferenceGroupNode"; value: WorkspaceReferenceGroupNode }
  | { type: "patchReferenceGroupNode"; id: string; memberNodeIds: string[] }
  | { type: "addDnaNode"; value: WorkspaceDnaNode }
  | { type: "addFrameNode"; value: WorkspaceFrameNode }
  | { type: "patchFrameNode"; id: string; patch: Partial<Pick<WorkspaceFrameNode, "sourceAssetId" | "frameAssetId" | "sourceName" | "name" | "timestampSeconds" | "status">> }
  | { type: "addUpscaleNode"; value: WorkspaceUpscaleNode }
  | { type: "patchUpscaleNode"; id: string; patch: Partial<Pick<WorkspaceUpscaleNode, "sourceAssetId" | "outputAssetId" | "name" | "scale" | "sourceWidth" | "sourceHeight" | "outputWidth" | "outputHeight" | "status">> }
  | { type: "addTikTokNode"; value: WorkspaceTikTokNode }
  | { type: "patchTikTokNode"; id: string; patch: Partial<Pick<WorkspaceTikTokNode, "url" | "audioMode" | "assetId" | "name" | "durationSeconds" | "width" | "height" | "status">> }
  | { type: "addEdge"; value: WorkspaceEdge }
  | { type: "removeEdge"; id: string }
  | { type: "addGenerationNode"; value: WorkspaceGenerationNode; edges: WorkspaceEdge[] }
  | { type: "upsertResultNode"; value: WorkspaceResultNode; edge: WorkspaceEdge }
  | {
      type: "patchGenerationNode";
      id: string;
      patch: Partial<Pick<WorkspaceGenerationNode, "prompt" | "generationKind" | "status" | "jobIds" | "errorCode">>;
    }
  | { type: "moveNode"; id: string; x: number; y: number }
  | { type: "removeNode"; id: string };

export const INITIAL_CANVAS_WORKSPACE_STATE: CanvasWorkspaceState = {
  ...EMPTY_WORKSPACE_SNAPSHOT,
  settings: {
    ...EMPTY_WORKSPACE_SNAPSHOT.settings,
    image: { ...EMPTY_WORKSPACE_SNAPSHOT.settings.image },
    video: { ...EMPTY_WORKSPACE_SNAPSHOT.settings.video },
  },
  viewport: { ...EMPTY_WORKSPACE_SNAPSHOT.viewport },
  nodes: [],
  edges: [],
};

export function canvasWorkspaceReducer(
  state: CanvasWorkspaceState,
  action: CanvasWorkspaceAction,
): CanvasWorkspaceState {
  if (action.type === "load") return action.value;
  if (action.type === "prompt") return { ...state, prompt: action.value };
  if (action.type === "mode") return { ...state, settings: { ...state.settings, mode: action.value } };
  if (action.type === "ratio") {
    return {
      ...state,
      settings: {
        ...state.settings,
        ratio: action.value,
        resolution: action.value === "auto" ? "1K" : state.settings.resolution,
      },
    };
  }
  if (action.type === "resolution") {
    return {
      ...state,
      settings: {
        ...state.settings,
        resolution: action.value,
        ratio: state.settings.ratio === "auto" && action.value !== "1K" ? "1:1" : state.settings.ratio,
      },
    };
  }
  if (action.type === "quantity") return { ...state, settings: { ...state.settings, quantity: action.value } };
  if (action.type === "imageModel") {
    return { ...state, settings: { ...state.settings, image: { ...state.settings.image, model: action.value } } };
  }
  if (action.type === "imageQuality") {
    return { ...state, settings: { ...state.settings, image: { ...state.settings.image, quality: action.value } } };
  }
  if (action.type === "videoModel") {
    const resolution = defaultAnimationResolution(action.value);
    const minDuration = action.value.startsWith("seedance-") ? 4 : 3;
    const durationSeconds = Math.min(
      maxAnimationDuration(action.value),
      Math.max(minDuration, state.settings.video.durationSeconds),
    );
    return {
      ...state,
      settings: {
        ...state.settings,
        video: { ...state.settings.video, model: action.value, resolution, durationSeconds },
      },
    };
  }
  if (action.type === "videoResolution") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, resolution: action.value } } };
  }
  if (action.type === "videoDuration") {
    const minDuration = state.settings.video.model.startsWith("seedance-") ? 4 : 3;
    const durationSeconds = Math.min(
      maxAnimationDuration(state.settings.video.model),
      Math.max(minDuration, action.value),
    );
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, durationSeconds } } };
  }
  if (action.type === "videoMovement") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, movement: action.value } } };
  }
  if (action.type === "videoAspectRatio") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, aspectRatio: action.value } } };
  }
  if (action.type === "motionResolution") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, motionResolution: action.value } } };
  }
  if (action.type === "motionOrientation") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, characterOrientation: action.value } } };
  }
  if (action.type === "zoom") {
    return { ...state, viewport: { ...state.viewport, zoom: Math.min(2, Math.max(.25, action.value)) } };
  }
  if (action.type === "setViewport") {
    return { ...state, viewport: { ...state.viewport, x: action.x, y: action.y } };
  }
  if (action.type === "resetViewport") {
    return { ...state, viewport: { x: 0, y: 0, zoom: 1 } };
  }
  if (action.type === "addAssetNode" || action.type === "addUploadNode" || action.type === "addTextNode" || action.type === "addReferenceGroupNode" || action.type === "addDnaNode" || action.type === "addFrameNode" || action.type === "addUpscaleNode" || action.type === "addTikTokNode") {
    return { ...state, nodes: [...state.nodes, action.value] };
  }
  if (action.type === "patchUploadNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "upload" ? { ...node, ...action.patch } : node
      ),
    };
  }
  if (action.type === "patchTextNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "text" ? { ...node, text: action.text } : node
      ),
    };
  }
  if (action.type === "patchReferenceGroupNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "references" ? { ...node, memberNodeIds: action.memberNodeIds } : node
      ),
    };
  }
  if (action.type === "patchFrameNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "frame" ? { ...node, ...action.patch } : node
      ),
    };
  }
  if (action.type === "patchUpscaleNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "upscale" ? { ...node, ...action.patch } : node
      ),
    };
  }
  if (action.type === "patchTikTokNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "tiktok" ? { ...node, ...action.patch } : node
      ),
    };
  }
  if (action.type === "addEdge") {
    if (state.edges.some((edge) => edge.source === action.value.source && edge.target === action.value.target && edge.role === action.value.role)) {
      return state;
    }
    return { ...state, edges: [...state.edges, action.value] };
  }
  if (action.type === "removeEdge") {
    return { ...state, edges: state.edges.filter((edge) => edge.id !== action.id) };
  }
  if (action.type === "addGenerationNode") {
    return {
      ...state,
      nodes: [...state.nodes, action.value],
      edges: [...state.edges, ...action.edges],
    };
  }
  if (action.type === "upsertResultNode") {
    const nodes = state.nodes.some((node) => node.id === action.value.id)
      ? state.nodes.map((node) => node.id === action.value.id ? action.value : node)
      : [...state.nodes, action.value];
    const edges = state.edges.some((edge) => edge.id === action.edge.id)
      ? state.edges
      : [...state.edges, action.edge];
    return { ...state, nodes, edges };
  }
  if (action.type === "patchGenerationNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id && node.type === "generation"
          ? { ...node, ...action.patch }
          : node
      ),
    };
  }
  if (action.type === "moveNode") {
    return {
      ...state,
      nodes: state.nodes.map((node): WorkspaceNode =>
        node.id === action.id ? { ...node, x: action.x, y: action.y } : node
      ),
    };
  }
  if (action.type === "removeNode") {
    return {
      ...state,
      nodes: state.nodes.filter((node) => node.id !== action.id),
      edges: state.edges.filter((edge) => edge.source !== action.id && edge.target !== action.id),
    };
  }
  return state;
}

export function canvasSettingsSummary(settings: CanvasSettings, hasVideoSource = false) {
  if (settings.mode === "video") {
    if (hasVideoSource) return `Motion · ${settings.video.motionResolution} · x${settings.quantity}`;
    const movement = settings.video.movement === "subtle"
      ? "Suave"
      : settings.video.movement === "dynamic"
        ? "Dinâmico"
        : "Natural";
    return `Vídeo · ${settings.video.resolution} · ${settings.video.durationSeconds}s · ${movement} · x${settings.quantity}`;
  }
  return `Imagem · ${settings.ratio} · ${settings.resolution} · x${settings.quantity}`;
}

export function nextCanvasNodePosition(count: number, viewportWidth: number) {
  const mobile = viewportWidth <= 720;
  const nodeWidth = mobile ? 180 : 210;
  const margin = mobile ? 20 : 32;
  const gap = mobile ? 16 : 24;
  const usableWidth = Math.max(nodeWidth, viewportWidth - margin * 2);
  const columns = Math.max(1, Math.floor((usableWidth + gap) / (nodeWidth + gap)));
  const column = count % columns;
  const row = Math.floor(count / columns);
  return {
    x: margin + column * (nodeWidth + gap),
    y: 72 + row * 72,
  };
}
