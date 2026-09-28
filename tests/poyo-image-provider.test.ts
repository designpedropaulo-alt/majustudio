import { afterEach, describe, expect, it, vi } from "vitest";
import { PoyoGptImageProvider } from "../src/server/poyo-image-provider";
import type { GenerationRequest } from "../src/shared/generation-execution";

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1]);

afterEach(() => vi.unstubAllGlobals());

describe("PoYo GPT Image 2.5 adapter", () => {
  it("uploads private reference bytes, submits the selected config, parses file_url, and returns actual credits", async () => {
    let uploadBody: Record<string, unknown> | undefined;
    let submitBody: Record<string, any> | undefined;
    const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/common/upload/base64")) {
        uploadBody = JSON.parse(String(init?.body));
        return Response.json({ success: true, data: { file_url: "https://storage.poyo.ai/temp/ref.png" } });
      }
      if (url.endsWith("/api/generate/submit")) {
        submitBody = JSON.parse(String(init?.body));
        return Response.json({ code: 200, data: { task_id: "task-123" } });
      }
      if (url.endsWith("/api/generate/status/task-123")) {
        return Response.json({ code: 200, data: { status: "finished", credits_amount: 5.99, files: [{ file_url: "https://storage.poyo.ai/generated/result.png", file_type: "image" }] } });
      }
      if (url === "https://storage.poyo.ai/generated/result.png") return new Response(PNG, { headers: { "Content-Type": "image/png" } });
      throw new Error(`unexpected_test_url:${url}`);
    });
    vi.stubGlobal("fetch", fakeFetch);

    const config = { model: "gpt-image-2.5-sunburst" as const, quality: "medium" as const, resolution: "2K" as const, aspectRatio: "9:16" as const };
    const preflight: GenerationRequest["preflight"] = { version: 1, id: "pf-1", projectId: "p-1", sourceNodeId: "image-1", kind: "image", prompt: "Portrait product image", controls: { composition: "free", clothes: "free", scene: "free", identity: "free" }, imageGenerationConfig: config, references: [], dna: null, ready: true, issues: [], provider: null, createdAt: new Date(0).toISOString() };
    const request: GenerationRequest = { version: 1, projectId: "p-1", preflightId: "pf-1", sourceNodeId: "image-1", kind: "image", prompt: preflight.prompt, preflight, imageGenerationConfig: config };
    const result = await new PoyoGptImageProvider({ POYO_API_KEY: "test-key" }).generate(request, { references: [{ assetId: "ref-1", role: "composition", name: "Composition", mimeType: "image/png", bytes: PNG }] });

    expect(uploadBody?.base64_data).toMatch(/^data:image\/png;base64,/);
    expect(submitBody).toMatchObject({ model: "gpt-image-2.5-sunburst", input: { quality: "medium", resolution: "2K", size: "9:16", image_urls: ["https://storage.poyo.ai/temp/ref.png"] } });
    expect(result).toMatchObject({ width: 1, height: 1, mimeType: "image/png", metadata: { providerTaskId: "task-123", providerModel: "gpt-image-2.5-sunburst", estimatedCredits: 5.99, actualCredits: 5.99, referenceCount: 1 } });
    expect(fakeFetch.mock.calls.some(([url]) => String(url) === "https://api.poyo.ai/api/generate/status/task-123")).toBe(true);
  });
});
