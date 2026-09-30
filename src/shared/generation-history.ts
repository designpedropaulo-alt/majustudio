import type { GenerationJobStatus } from "./generation-execution";
import type { GenerationKind } from "./generation";

export type GenerationHistoryEntry = {
  jobId: string;
  kind: GenerationKind;
  status: GenerationJobStatus;
  providerKey: string | null;
  providerModel: string | null;
  errorCode: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  resultId: string | null;
  resultUrl: string | null;
  mimeType: string | null;
  estimatedCredits: number | null;
  actualCredits: number | null;
};

export type GenerationHistoryResponse = {
  entries: GenerationHistoryEntry[];
};
