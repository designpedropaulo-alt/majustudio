import type { GenerationRequest, ImageGenerationProvider, ProviderOutput } from "../shared/generation-execution";

// Deterministic 1x1 PNG used only to prove the MAJUSTUDIO-owned pipeline.
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="), c => c.charCodeAt(0));

export class MockImageProvider implements ImageGenerationProvider {
  readonly key = "mock-image-v1";
  readonly capabilities = ["image.textToImage", "image.imageToImage", "image.multiReference", "identity.reference", "composition.reference"] as const;
  async generate(request: GenerationRequest): Promise<ProviderOutput> {
    if (request.kind !== "image") throw new Error("mock_unsupported_kind");
    return { bytes: PNG.slice(), mimeType: "image/png", width: 1, height: 1, metadata: { mock: true, promptLength: request.prompt.length } };
  }
}

const providers: Record<string, ImageGenerationProvider> = { "mock-image-v1": new MockImageProvider() };
export function getImageProvider(key = "mock-image-v1") {
  const provider = providers[key];
  if (!provider) throw new Error("provider_not_registered");
  return provider;
}
