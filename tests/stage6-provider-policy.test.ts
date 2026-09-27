import { describe, expect, it } from "vitest";
import { PROVIDER_POLICY, supportsCapabilities, type ProviderDescriptor } from "../src/shared/provider-registry";
describe("Stage 6 multiprovider policy",()=>{
 it("keeps permanent assets owned by MAJUSTUDIO",()=>expect(PROVIDER_POLICY.permanentAssetOwner).toBe("majustudio-r2"));
 it("requires enabled provider capabilities",()=>{const p:ProviderDescriptor={key:"x",family:"external",enabled:true,capabilities:["image.textToImage"]};expect(supportsCapabilities(p,["image.textToImage"])).toBe(true);expect(supportsCapabilities(p,["seed"])).toBe(false);});
});
