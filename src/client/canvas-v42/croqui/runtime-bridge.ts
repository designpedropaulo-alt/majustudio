import type { CanvasBoard } from "../../../shared/canvas";
import type { ImageGenerationConfig } from "../../../shared/image-generation-config";
import { executeCanvasImageAnimation, executeCanvasVideoReplication } from "../../generation-client";
import { canvasBoardToV42, type V42BoardSnapshot, type V42Result } from "../canvas-v42-adapter";
import { executeV42ImageGeneration } from "../canvas-v42-generation";
import { applyV42ResultAction, loadV42Resources, setV42Favorite, type V42ResourceAction } from "../canvas-v42-resources";
import { loadV42Project, saveV42Board, saveV42Project } from "../canvas-v42-store";
import { uploadV42Files, type V42UploadedAsset } from "../canvas-v42-upload";
import { coerceV42AnimationConfig, coerceV42ImageConfig, coerceV42MotionConfig, v42GenerationCount } from "../v42-generation-config";
import type { V42ResourceBundle } from "./resource-catalog";
import { V42_APPROVED_SOURCE } from "./canonical-source";

export type CroquiGenerationStatus = {
  status: string;
  progress?: number;
  stage: string;
  completed?: number;
  total?: number;
};

export type CroquiRuntimeState = {
  projectId: string;
  board: CanvasBoard;
  snapshot: V42BoardSnapshot;
  resources: V42ResourceBundle;
};

export class V42CroquiRuntimeBridge {
  static readonly approvedSource = V42_APPROVED_SOURCE;
  #state: CroquiRuntimeState | null = null;

  constructor(readonly projectId: string) {
    if (!projectId.trim()) throw new Error("v42_croqui_project_required");
  }

  get state(): CroquiRuntimeState {
    if (!this.#state) throw new Error("v42_croqui_not_loaded");
    return this.#state;
  }

  async load(): Promise<CroquiRuntimeState> {
    const [project, resources] = await Promise.all([
      loadV42Project(this.projectId),
      loadV42Resources(this.projectId),
    ]);
    this.#state = {
      projectId: this.projectId,
      board: project.baseBoard,
      snapshot: project.snapshot,
      resources,
    };
    return this.state;
  }

  async refreshResources(): Promise<CroquiRuntimeState> {
    const current = this.state;
    const resources = await loadV42Resources(this.projectId);
    this.#state = { ...current, resources };
    return this.state;
  }

  async saveSnapshot(snapshot: V42BoardSnapshot): Promise<CroquiRuntimeState> {
    const current = this.state;
    const board = await saveV42Project({
      projectId: this.projectId,
      snapshot,
      baseBoard: current.board,
    });
    this.#state = { ...current, board, snapshot: canvasBoardToV42(board) };
    return this.state;
  }

  async saveNodeGenerationConfig(nodeId: string, raw: Record<string, unknown>): Promise<CroquiRuntimeState> {
    const current = this.state;
    const source = current.board.nodes.find((node) => node.id === nodeId);
    if (!source) throw new Error("v42_config_node_missing");

    const board: CanvasBoard = {
      ...current.board,
      nodes: current.board.nodes.map((node) => {
        if (node.id !== nodeId) return node;
        if (node.kind === "image") return { ...node, imageGenerationConfig: coerceV42ImageConfig(raw) };
        if (node.kind === "video_animate") {
          const config = coerceV42AnimationConfig(raw);
          return { ...node, imageAnimationConfig: config, videoDurationSeconds: config.durationSeconds };
        }
        if (node.kind === "video_replicate") return { ...node, videoGenerationConfig: coerceV42MotionConfig(raw) };
        return node;
      }),
    };
    const saved = await saveV42Board(this.projectId, board);
    this.#state = { ...current, board: saved, snapshot: canvasBoardToV42(saved) };
    return this.state;
  }

  async generateImage(input: {
    sourceNodeId: string;
    snapshot: V42BoardSnapshot;
    quantity: 1 | 2 | 3 | 4;
    config?: ImageGenerationConfig | Record<string, unknown>;
    onStatus?: (status: CroquiGenerationStatus) => void;
  }): Promise<CroquiRuntimeState> {
    const current = this.state;
    const generated = await executeV42ImageGeneration({
      projectId: this.projectId,
      sourceNodeId: input.sourceNodeId,
      quantity: input.quantity,
      snapshot: input.snapshot,
      baseBoard: current.board,
      config: input.config,
      onStatus: input.onStatus,
    });
    const resources = await loadV42Resources(this.projectId);
    this.#state = { ...current, board: generated.board, snapshot: generated.snapshot, resources };
    return this.state;
  }

  async generateVideo(input: {
    sourceNodeId: string;
    snapshot: V42BoardSnapshot;
    config?: Record<string, unknown> | null;
    onStatus?: (status: CroquiGenerationStatus) => void;
  }): Promise<CroquiRuntimeState> {
    await this.saveSnapshot(input.snapshot);
    let current = this.state;
    let source = current.board.nodes.find((node) => node.id === input.sourceNodeId);
    if (!source) throw new Error("v42_video_node_missing");
    const quantity = v42GenerationCount(input.config);

    if (source.kind === "video_animate") {
      const config = coerceV42AnimationConfig(input.config ?? source.imageAnimationConfig as unknown as Record<string, unknown> | undefined);
      const configuredBoard: CanvasBoard = {
        ...current.board,
        nodes: current.board.nodes.map((node) => node.id === source!.id ? { ...node, imageAnimationConfig: config, videoDurationSeconds: config.durationSeconds } : node),
      };
      let board = await saveV42Board(this.projectId, configuredBoard);
      current = { ...current, board, snapshot: canvasBoardToV42(board) };
      this.#state = current;

      for (let index = 0; index < quantity; index += 1) {
        const completedBefore = index;
        const generated = await executeCanvasImageAnimation({
          projectId: this.projectId,
          sourceNodeId: input.sourceNodeId,
          board,
          config,
          onStatus: (status) => input.onStatus?.({ ...status, completed: completedBefore, total: quantity }),
        });
        board = generated.board;
        input.onStatus?.({
          status: "succeeded",
          progress: Math.round(((index + 1) / quantity) * 100),
          stage: index + 1 < quantity ? `Vídeo ${index + 1}/${quantity} concluído` : "Concluído",
          completed: index + 1,
          total: quantity,
        });
      }

      const resources = await loadV42Resources(this.projectId);
      this.#state = { ...current, board, snapshot: canvasBoardToV42(board), resources };
      return this.state;
    }

    if (source.kind === "video_replicate") {
      const config = coerceV42MotionConfig(input.config ?? source.videoGenerationConfig as unknown as Record<string, unknown> | undefined);
      const configuredBoard: CanvasBoard = {
        ...current.board,
        nodes: current.board.nodes.map((node) => node.id === source!.id ? { ...node, videoGenerationConfig: config } : node),
      };
      let board = await saveV42Board(this.projectId, configuredBoard);
      current = { ...current, board, snapshot: canvasBoardToV42(board) };
      this.#state = current;

      for (let index = 0; index < quantity; index += 1) {
        const completedBefore = index;
        const generated = await executeCanvasVideoReplication({
          projectId: this.projectId,
          sourceNodeId: input.sourceNodeId,
          board,
          onStatus: (status) => input.onStatus?.({ ...status, completed: completedBefore, total: quantity }),
        });
        board = generated.board;
        input.onStatus?.({
          status: "succeeded",
          progress: Math.round(((index + 1) / quantity) * 100),
          stage: index + 1 < quantity ? `Vídeo ${index + 1}/${quantity} concluído` : "Concluído",
          completed: index + 1,
          total: quantity,
        });
      }

      const resources = await loadV42Resources(this.projectId);
      this.#state = { ...current, board, snapshot: canvasBoardToV42(board), resources };
      return this.state;
    }

    throw new Error("v42_video_kind_invalid");
  }

  async upload(files: File[]): Promise<V42UploadedAsset[]> {
    const uploaded = await uploadV42Files(files);
    const resources = await loadV42Resources(this.projectId);
    this.#state = { ...this.state, resources };
    return uploaded;
  }

  async favorite(assetId: string, favorite: boolean): Promise<CroquiRuntimeState> {
    const current = this.state;
    const result = current.resources.results.find((candidate) => candidate.id === assetId);
    await setV42Favorite(assetId, favorite, result ? "result" : "library");
    this.#state = {
      ...current,
      resources: {
        ...current.resources,
        assets: current.resources.assets.map((asset) => asset.id === assetId ? { ...asset, favorite } : asset),
        results: current.resources.results.map((candidate) => candidate.id === assetId ? { ...candidate, favorite } : candidate),
      },
    };
    return this.state;
  }

  async actOnResult(result: V42Result, action: V42ResourceAction): Promise<CroquiRuntimeState> {
    const current = this.state;
    const prepared = applyV42ResultAction({ board: current.board, resultId: result.id, action });
    const board = await saveV42Board(this.projectId, prepared.board);
    this.#state = { ...current, board, snapshot: canvasBoardToV42(board) };
    return this.state;
  }
}
