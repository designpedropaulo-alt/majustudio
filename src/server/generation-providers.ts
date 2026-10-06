import type { ImageGenerationProvider } from "../shared/generation-execution";
import { supportsCapabilities, type ProviderCapability, type ProviderDescriptor } from "../shared/provider-registry";
import { PoyoGptImageProvider, type PoyoImageProviderEnv } from "./poyo-image-provider";

export type ImageProviderEnv = PoyoImageProviderEnv & { ENABLE_PAID_IMAGE_PROVIDER?: string };

export function getImageProvider(
  env: ImageProviderEnv = {},
  required: readonly ProviderCapability[] = ["image.textToImage"],
) {
  const ready = env.ENABLE_PAID_IMAGE_PROVIDER === "true" && Boolean(env.POYO_API_KEY?.trim());
  if (!ready) throw new Error("provider_not_configured");

  const provider: ImageGenerationProvider = new PoyoGptImageProvider(env);
  const descriptor: ProviderDescriptor = {
    key: provider.key,
    family: "external",
    enabled: true,
    capabilities: provider.capabilities,
  };
  if (!supportsCapabilities(descriptor, required)) throw new Error("provider_not_registered");
  return provider;
}
