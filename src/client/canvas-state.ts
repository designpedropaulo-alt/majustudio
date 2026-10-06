export type CanvasMode = "image" | "video";
export type CanvasRatio = "1:1" | "4:5" | "3:4" | "9:16" | "16:9";
export type CanvasResolution = "1K" | "2K" | "4K";

export type CanvasSettings = {
  mode: CanvasMode;
  ratio: CanvasRatio;
  resolution: CanvasResolution;
  quantity: 1 | 2 | 3 | 4;
};

export type CanvasWorkspaceState = {
  prompt: string;
  settings: CanvasSettings;
  viewport: { x: number; y: number; zoom: number };
};

export type CanvasWorkspaceAction =
  | { type: "prompt"; value: string }
  | { type: "mode"; value: CanvasMode }
  | { type: "ratio"; value: CanvasRatio }
  | { type: "resolution"; value: CanvasResolution }
  | { type: "quantity"; value: 1 | 2 | 3 | 4 }
  | { type: "zoom"; value: number }
  | { type: "resetViewport" };

export const INITIAL_CANVAS_WORKSPACE_STATE: CanvasWorkspaceState = {
  prompt: "",
  settings: { mode: "image", ratio: "1:1", resolution: "2K", quantity: 3 },
  viewport: { x: 0, y: 0, zoom: 1 },
};

export function canvasWorkspaceReducer(
  state: CanvasWorkspaceState,
  action: CanvasWorkspaceAction,
): CanvasWorkspaceState {
  if (action.type === "prompt") return { ...state, prompt: action.value };
  if (action.type === "mode") return { ...state, settings: { ...state.settings, mode: action.value } };
  if (action.type === "ratio") return { ...state, settings: { ...state.settings, ratio: action.value } };
  if (action.type === "resolution") return { ...state, settings: { ...state.settings, resolution: action.value } };
  if (action.type === "quantity") return { ...state, settings: { ...state.settings, quantity: action.value } };
  if (action.type === "zoom") {
    return { ...state, viewport: { ...state.viewport, zoom: Math.min(2, Math.max(.25, action.value)) } };
  }
  if (action.type === "resetViewport") return { ...state, viewport: { x: 0, y: 0, zoom: 1 } };
  return state;
}

export function canvasSettingsSummary(settings: CanvasSettings) {
  return `${settings.mode === "image" ? "Imagem" : "Vídeo"} · ${settings.ratio} · ${settings.resolution} · x${settings.quantity}`;
}
