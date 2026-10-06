import {
  EMPTY_WORKSPACE_SNAPSHOT,
  type WorkspaceAssetNode,
  type WorkspaceDnaNode,
  type WorkspaceEdge,
  type WorkspaceGenerationNode,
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
  | { type: "videoResolution"; value: WorkspaceVideoResolution }
  | { type: "videoDuration"; value: 5 | 10 }
  | { type: "videoMovement"; value: WorkspaceVideoMovement }
  | { type: "zoom"; value: number }
  | { type: "setViewport"; x: number; y: number }
  | { type: "resetViewport" }
  | { type: "addAssetNode"; value: WorkspaceAssetNode }
  | { type: "addDnaNode"; value: WorkspaceDnaNode }
  | { type: "addGenerationNode"; value: WorkspaceGenerationNode; edges: WorkspaceEdge[] }
  | { type: "upsertResultNode"; value: WorkspaceResultNode; edge: WorkspaceEdge }
  | {
      type: "patchGenerationNode";
      id: string;
      patch: Partial<Pick<WorkspaceGenerationNode, "status" | "jobIds" | "errorCode">>;
    }
  | { type: "moveNode"; id: string; x: number; y: number }
  | { type: "removeNode"; id: string };

export const INITIAL_CANVAS_WORKSPACE_STATE: CanvasWorkspaceState = {
  ...EMPTY_WORKSPACE_SNAPSHOT,
  settings: {
    ...EMPTY_WORKSPACE_SNAPSHOT.settings,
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
  if (action.type === "ratio") return { ...state, settings: { ...state.settings, ratio: action.value } };
  if (action.type === "resolution") return { ...state, settings: { ...state.settings, resolution: action.value } };
  if (action.type === "quantity") return { ...state, settings: { ...state.settings, quantity: action.value } };
  if (action.type === "videoResolution") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, resolution: action.value } } };
  }
  if (action.type === "videoDuration") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, durationSeconds: action.value } } };
  }
  if (action.type === "videoMovement") {
    return { ...state, settings: { ...state.settings, video: { ...state.settings.video, movement: action.value } } };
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
  if (action.type === "addAssetNode" || action.type === "addDnaNode") {
    return { ...state, nodes: [...state.nodes, action.value] };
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

export function canvasSettingsSummary(settings: CanvasSettings) {
  if (settings.mode === "video") {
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
