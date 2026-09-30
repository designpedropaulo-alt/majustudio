export type GenerationErrorCategory = "credits" | "input" | "configuration" | "timeout" | "provider" | "storage" | "network" | "unknown";

export type GenerationErrorDiagnostic = {
  code: string;
  category: GenerationErrorCategory;
  message: string;
  retryable: boolean;
};

function normalizeCode(value: unknown, fallback = "generation_failed") {
  if (value instanceof Error && value.message) return value.message.trim().slice(0, 300);
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, 300);
  return fallback;
}

export function diagnoseGenerationError(value: unknown, fallback = "generation_failed"): GenerationErrorDiagnostic {
  const code = normalizeCode(value, fallback);
  const lower = code.toLowerCase();

  if (/(credit|balance|quota|insufficient|billing)/.test(lower)) {
    return { code, category: "credits", message: "Créditos insuficientes ou limite do provider atingido. Verifique o saldo antes de tentar novamente.", retryable: false };
  }
  if (/(timeout|timed out)/.test(lower)) {
    return { code, category: "timeout", message: "A geração demorou além do limite. O job pode continuar no provider; tente retomar antes de criar uma nova geração.", retryable: true };
  }
  if (/(missing|not_found|not found|too_large|too large|anchor|source|reference|blob)/.test(lower)) {
    return { code, category: "input", message: "Há um arquivo ou referência inválida/ausente. Corrija as conexões ou o arquivo antes de gerar novamente.", retryable: false };
  }
  if (/(invalid_|preflight_not_ready|kind_not_supported|unsupported|config)/.test(lower)) {
    return { code, category: "configuration", message: "A configuração deste bloco não está pronta para gerar. Revise os ajustes e conexões.", retryable: false };
  }
  if (/(canvas_save|canvas_reload|storage|r2|database|d1)/.test(lower)) {
    return { code, category: "storage", message: "O Studio não conseguiu salvar ou recuperar o resultado. Tente novamente; se persistir, use o código abaixo no diagnóstico.", retryable: true };
  }
  if (/(network|fetch|connection|status_failed)/.test(lower)) {
    return { code, category: "network", message: "Falha de comunicação com o servidor/provider. Tente novamente em alguns instantes.", retryable: true };
  }
  if (/(provider|poyo|kling|generation_failed|motion_transfer_failed|image_animation_failed)/.test(lower)) {
    return { code, category: "provider", message: "O provider não conseguiu concluir a geração. Você pode tentar novamente.", retryable: true };
  }
  return { code, category: "unknown", message: "A geração falhou. Tente novamente; se o erro persistir, use o código abaixo no diagnóstico.", retryable: true };
}

export class GenerationExecutionError extends Error {
  readonly code: string;
  readonly category: GenerationErrorCategory;
  readonly retryable: boolean;
  readonly jobId?: string;
  readonly providerKey?: string | null;

  constructor(diagnostic: GenerationErrorDiagnostic, meta?: { jobId?: string; providerKey?: string | null }) {
    super(diagnostic.message);
    this.name = "GenerationExecutionError";
    this.code = diagnostic.code;
    this.category = diagnostic.category;
    this.retryable = diagnostic.retryable;
    this.jobId = meta?.jobId;
    this.providerKey = meta?.providerKey;
  }
}

export function generationExecutionError(value: unknown, fallback?: string, meta?: { jobId?: string; providerKey?: string | null }) {
  if (value instanceof GenerationExecutionError) return value;
  return new GenerationExecutionError(diagnoseGenerationError(value, fallback), meta);
}
