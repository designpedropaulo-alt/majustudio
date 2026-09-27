import type { GenerationRequest, ImageGenerationProvider, ProviderOutput } from "../shared/generation-execution";
import { PROVIDER_POLICY, supportsCapabilities, type ProviderCapability, type ProviderDescriptor } from "../shared/provider-registry";

// Deterministic 1x1 PNG used only to prove the MAJUSTUDIO-owned pipeline.
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="), c => c.charCodeAt(0));

export class MockImageProvider implements ImageGenerationProvider {
  readonly key = "mock-image-v1";
  readonly capabilities = ["image.textToImage", "image.imageToImage", "image.multiReference", "identity.reference", "composition.reference"] as const;
  async generate(request: GenerationRequest): Promise<ProviderOutput> {
    if (request.kind !== "image") throw new Error("mock_unsupported_kind");
    return { bytes: PNG.slice(), mimeType: "image/png", width: 1, height: 1, metadata: { mock: true, promptLength: request.prompt.length, permanentAssetOwner: PROVIDER_POLICY.permanentAssetOwner } };
  }
}

const mock = new MockImageProvider();
const descriptors: Record<string, ProviderDescriptor> = {
  [mock.key]: { key: mock.key, family: "mock", enabled: true, capabilities: mock.capabilities },
};
const providers: Record<string, ImageGenerationProvider> = { [mock.key]: mock };

export function getImageProvider(key = mock.key, required: readonly ProviderCapability[] = ["image.textToImage"]) {
  const provider = providers[key];
  const descriptor = descriptors[key];
  if (!provider || !descriptor || !supportsCapabilities(descriptor, required)) throw new Error("provider_not_registered");
  return provider;
}
