import type { GenerationRequest, ImageGenerationProvider, ProviderOutput } from "../shared/generation-execution";
import { PROVIDER_POLICY, supportsCapabilities, type ProviderCapability, type ProviderDescriptor } from "../shared/provider-registry";
import { PoyoGptImageProvider, type PoyoImageProviderEnv } from "./poyo-image-provider";

const PNG=Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="),c=>c.charCodeAt(0));
export class MockImageProvider implements ImageGenerationProvider{readonly key="mock-image-v1";readonly capabilities=["image.textToImage","image.imageToImage","image.multiReference","identity.reference","composition.reference"] as const;async generate(request:GenerationRequest):Promise<ProviderOutput>{if(request.kind!=="image")throw new Error("mock_unsupported_kind");return{bytes:PNG.slice(),mimeType:"image/png",width:1,height:1,metadata:{mock:true,promptLength:request.prompt.length,permanentAssetOwner:PROVIDER_POLICY.permanentAssetOwner}};}}
const mock=new MockImageProvider();
export type ImageProviderEnv=PoyoImageProviderEnv&{ENABLE_PAID_IMAGE_PROVIDER?:string};
export function getImageProvider(env:ImageProviderEnv={},required:readonly ProviderCapability[]=["image.textToImage"]){
  const paid=env.ENABLE_PAID_IMAGE_PROVIDER==="true"&&Boolean(env.POYO_API_KEY?.trim());
  const provider:ImageGenerationProvider=paid?new PoyoGptImageProvider(env):mock;
  const descriptor:ProviderDescriptor={key:provider.key,family:paid?"external":"mock",enabled:true,capabilities:provider.capabilities};
  if(!supportsCapabilities(descriptor,required))throw new Error("provider_not_registered");
  return provider;
}
