import type { CanvasBoard } from "../../../shared/canvas";
import type { ImageGenerationConfig } from "../../../shared/image-generation-config";
import { executeCanvasImageAnimation, executeCanvasVideoReplication } from "../../generation-client";
import { canvasBoardToV42, type V42BoardSnapshot, type V42Result } from "../canvas-v42-adapter";
import { executeV42ImageGeneration } from "../canvas-v42-generation";
import { applyV42ResultAction, loadV42Resources, setV42Favorite, type V42ResourceAction } from "../canvas-v42-resources";
import { loadV42Project, saveV42Board, saveV42Project } from "../canvas-v42-store";
import { uploadV42Files, type V42UploadedAsset } from "../canvas-v42-upload";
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

  async generateImage(input: {
    sourceNodeId: string;
    snapshot: V42BoardSnapshot;
    quantity: 1 | 2 | 3 | 4;
    config?: ImageGenerationConfig;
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
    onStatus?: (status: CroquiGenerationStatus) => void;
  }): Promise<CroquiRuntimeState> {
    await this.saveSnapshot(input.snapshot);
    const current = this.state;
    const source = current.board.nodes.find((node) => node.id === input.sourceNodeId);
    if (!source) throw new Error("v42_video_node_missing");

    const generated = source.kind === "video_animate"
      ? await executeCanvasImageAnimation({
          projectId: this.projectId,
          sourceNodeId: source.id,
          board: current.board,
          config: source.imageAnimationConfig!,
          onStatus: input.onStatus,
        })
      : source.kind === "video_replicate"
        ? await executeCanvasVideoReplication({
            projectId: this.projectId,
            sourceNodeId: source.id,
            board: current.board,
            onStatus: input.onStatus,
          })
        : null;

    if (!generated) throw new Error("v42_video_kind_invalid");
    const resources = await loadV42Resources(this.projectId);
    this.#state = { ...current, board: generated.board, snapshot: canvasBoardToV42(generated.board), resources };
    return this.state;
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
