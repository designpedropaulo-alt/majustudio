import type { VideoQuote } from "../shared/video";

type JsonRecord = Record<string, unknown>;

export const POYO_IMAGE_MODEL = "gpt-image-2.5-sunburst";
export const POYO_IMAGE_QUALITY = "medium";
export const POYO_IMAGE_RESOLUTION = "2K";
export const POYO_IMAGE_SIZE = "9:16";
export const POYO_IMAGE_ESTIMATED_CREDITS = 5.99;
export const PROVIDER_MEDIA_PUBLIC_ORIGIN = "https://majustudio-provider-media.designpedropaulo.workers.dev";

export type PoyoTask = {
  id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  progress: number;
  creditsAmount: number | null;
  files: Array<{ url: string; type: string | null }>;
  error: string | null;
};

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonRecord : null;
}

function normalizeStatus(value: unknown): PoyoTask["status"] {
  const raw = String(value ?? "").toLowerCase();
  if (["finished", "success", "succeeded"].includes(raw)) return "succeeded";
  if (["failed", "error"].includes(raw)) return "failed";
  if (["running", "processing"].includes(raw)) return "running";
  return "queued";
}

function normalizeFiles(value: unknown): PoyoTask["files"] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const row = asRecord(item);
    if (!row) return null;
    const url = String(row.file_url ?? row.url ?? "").trim();
    if (!url) return null;
    return { url, type: row.file_type == null ? null : String(row.file_type) };
  }).filter((item): item is { url: string; type: string | null } => Boolean(item));
}

function normalizeTask(value: unknown): PoyoTask {
  const row = asRecord(value) ?? {};
  return {
    id: String(row.task_id ?? row.id ?? ""),
    status: normalizeStatus(row.status),
    progress: Math.max(0, Math.min(100, Number(row.progress ?? 0) || 0)),
    creditsAmount: Number.isFinite(Number(row.credits_amount)) ? Number(row.credits_amount) : null,
    files: normalizeFiles(row.files),
    error: row.error_message == null ? null : String(row.error_message),
  };
}

function normalizeCreditKey(key: string) {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function numericCredits(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/,/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const CREDIT_DIRECT_KEYS = new Set([
  "credits", "credit", "balance", "creditbalance", "creditsbalance", "availablecredits", "remainingcredits",
  "currentcredits", "totalcredits", "usablecredits", "availablebalance", "remainingbalance", "currentbalance", "totalbalance",
]);
const CREDIT_VALUE_KEYS = new Set(["amount", "value", "available", "remaining", "current", "total"]);

export function parsePoyoCredits(value: unknown, depth = 0, creditContext = false): number | null {
  if (depth > 6 || value == null) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = parsePoyoCredits(item, depth + 1, creditContext);
      if (found != null) return found;
    }
    return null;
  }

  const row = asRecord(value);
  if (!row) return creditContext ? numericCredits(value) : null;

  for (const [rawKey, nested] of Object.entries(row)) {
    const key = normalizeCreditKey(rawKey);
    if (!CREDIT_DIRECT_KEYS.has(key)) continue;
    const direct = numericCredits(nested);
    if (direct != null) return direct;
    const found = parsePoyoCredits(nested, depth + 1, true);
    if (found != null) return found;
  }

  if (creditContext) {
    for (const [rawKey, nested] of Object.entries(row)) {
      if (!CREDIT_VALUE_KEYS.has(normalizeCreditKey(rawKey))) continue;
      const direct = numericCredits(nested);
      if (direct != null) return direct;
    }
  }

  for (const [rawKey, nested] of Object.entries(row)) {
    const key = normalizeCreditKey(rawKey);
    const nestedCreditContext = creditContext || key.includes("credit") || key.includes("balance");
    const found = parsePoyoCredits(nested, depth + 1, nestedCreditContext);
    if (found != null) return found;
  }
  return null;
}

export function publicProviderMediaUrl(value: string) {
  const input = new URL(value);
  if (!input.pathname.startsWith("/api/provider-media/")) return value;
  const publicOrigin = new URL(PROVIDER_MEDIA_PUBLIC_ORIGIN);
  input.protocol = publicOrigin.protocol;
  input.host = publicOrigin.host;
  return input.toString();
}

export function poyoImagePrompt(prompt: string) {
  const userPrompt = prompt.trim();
  return [
    "The subject is MAJU, an original fictional adult AI influencer. She is not a real person or public figure.",
    "Create a safe, non-sexual, fully clothed photorealistic image. Preserve identity only from the provided authorized MAJU reference image.",
    userPrompt,
  ].filter(Boolean).join("\n\n");
}

export class PoyoProvider {
  private readonly apiKey: string;
  private readonly baseUrl = "https://api.poyo.ai";

  constructor(apiKey: string | undefined) {
    if (!apiKey?.trim()) throw new Error("POYO_API_KEY_not_configured");
    this.apiKey = apiKey.trim();
  }

  private async request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.apiKey}`);
    headers.set("X-PoYo-Source", "majustudio");
    const response = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    const text = await response.text();
    let payload: unknown = null;
    try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
    const envelope = asRecord(payload);
    const businessCode = Number(envelope?.code);
    if (!response.ok || (Number.isFinite(businessCode) && businessCode >= 400)) {
      const detail = envelope?.detail ?? envelope?.error ?? envelope?.message ?? payload;
      throw new Error(`PoYo API ${response.status}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
    }
    return payload;
  }

  async getBalance() {
    const payload = await this.request("/api/user/balance");
    return parsePoyoCredits(payload);
  }

  async submitImage(input: { prompt: string; imageUrls?: string[] }) {
    const imageUrls = [...new Set((input.imageUrls ?? []).map((value) => value.trim()).filter(Boolean))]
      .map(publicProviderMediaUrl);
    if (imageUrls.length > 16) throw new Error("poyo_image_reference_limit_exceeded");
    const providerInput: Record<string, unknown> = {
      prompt: poyoImagePrompt(input.prompt),
      size: POYO_IMAGE_SIZE,
      resolution: POYO_IMAGE_RESOLUTION,
      quality: POYO_IMAGE_QUALITY,
      background: "auto",
      output_format: "png",
    };
    if (imageUrls.length) providerInput.image_urls = imageUrls;

    const payload = await this.request("/api/generate/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: POYO_IMAGE_MODEL, input: providerInput }),
    });
    const row = asRecord(payload);
    return normalizeTask(row?.data ?? row ?? payload);
  }

  async submit(input: { quote: VideoQuote; prompt: string; anchorUrl: string; sourceVideoUrl?: string | null }) {
    const prompt = input.prompt || "Preserve the MAJU identity and natural motion.";
    const anchorUrl = publicProviderMediaUrl(input.anchorUrl);
    const sourceVideoUrl = input.sourceVideoUrl ? publicProviderMediaUrl(input.sourceVideoUrl) : null;
    let providerInput: Record<string, unknown>;

    if (input.quote.mode === "video_replicate" && input.quote.engine === "kling") {
      if (!sourceVideoUrl) throw new Error("poyo_source_video_required");
      providerInput = {
        prompt,
        image_urls: [anchorUrl],
        video_urls: [sourceVideoUrl],
        character_orientation: "video",
        resolution: input.quote.resolution,
      };
    } else if (input.quote.mode === "video_replicate" && input.quote.engine === "seed") {
      if (!sourceVideoUrl) throw new Error("poyo_source_video_required");
      providerInput = {
        prompt,
        duration: input.quote.durationSeconds,
        resolution: input.quote.resolution,
        aspect_ratio: "auto",
        generate_audio: false,
        reference_image_urls: [anchorUrl],
        reference_video_urls: [sourceVideoUrl],
      };
    } else if (input.quote.mode === "video_animate" && input.quote.engine === "seed") {
      providerInput = {
        prompt,
        duration: input.quote.durationSeconds,
        resolution: input.quote.resolution,
        aspect_ratio: "auto",
        generate_audio: false,
        image_urls: [anchorUrl],
      };
    } else {
      providerInput = {
        prompt,
        duration: input.quote.durationSeconds,
        sound: false,
        aspect_ratio: "9:16",
        image_urls: [anchorUrl],
      };
    }

    const payload = await this.request("/api/generate/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: input.quote.model, input: providerInput }),
    });
    const row = asRecord(payload);
    return normalizeTask(row?.data ?? row ?? payload);
  }

  async getTask(id: string) {
    const payload = await this.request(`/api/generate/status/${encodeURIComponent(id)}`);
    const row = asRecord(payload);
    return normalizeTask(row?.data ?? row ?? payload);
  }
}
