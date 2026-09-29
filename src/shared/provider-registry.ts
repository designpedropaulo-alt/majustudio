export type ProviderFamily = "mock" | "external";
export type ProviderCapability = "image.textToImage" | "image.imageToImage" | "image.multiReference" | "identity.reference" | "composition.reference" | "video.motionTransfer" | "negativePrompt" | "seed" | "aspectRatio";
export type ProviderDescriptor = { key:string; family:ProviderFamily; capabilities:readonly ProviderCapability[]; enabled:boolean };
export const PROVIDER_POLICY = { canvasOwnsProviderChoice:false, permanentAssetOwner:"majustudio-r2" as const, externalUrlsAreTransient:true, paidExecutionRequiresExplicitEnablement:true };
export function supportsCapabilities(provider:ProviderDescriptor, required:readonly ProviderCapability[]){return provider.enabled&&required.every(cap=>provider.capabilities.includes(cap));}
