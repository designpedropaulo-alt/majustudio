import type { GenerationPreflightSnapshot } from "./generation";
export type IdentityAuthority = "canonical" | "free";
export type IdentityExecutionPlan = { authority:IdentityAuthority; profileId:"maju"|null; identityBoardAssetId:string|null; authorityAssetIds:string[]; rules:string[]; traits:unknown|null };
export function identityPlanFromPreflight(preflight:GenerationPreflightSnapshot):IdentityExecutionPlan {
 if(preflight.controls.identity!=="maju"||!preflight.dna)return{authority:"free",profileId:null,identityBoardAssetId:null,authorityAssetIds:[],rules:[],traits:null};
 const d=preflight.dna;return{authority:"canonical",profileId:"maju",identityBoardAssetId:d.identityBoardAssetId,authorityAssetIds:[...d.authorityAssetIds.faceClose,...d.authorityAssetIds.expressionAngle,...d.authorityAssetIds.fullBody,...d.authorityAssetIds.back],rules:[...d.rules],traits:d.traits};
}
