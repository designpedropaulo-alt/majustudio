import type { GenerationDnaSnapshot, GenerationReferenceSnapshot } from "./generation";
import type { GenerationRequest } from "./generation-execution";
export type GenerationProvenance = { version:1; resultId:string; request:GenerationRequest; dna:GenerationDnaSnapshot|null; references:GenerationReferenceSnapshot[]; provider:{key:string;model:string|null}; parameters:Record<string,unknown>; createdAt:string };
export function provenanceFrom(request:GenerationRequest,resultId:string,providerKey:string,parameters:Record<string,unknown>={}):GenerationProvenance{return{version:1,resultId,request,dna:request.preflight.dna,references:request.preflight.references,provider:{key:providerKey,model:null},parameters,createdAt:new Date().toISOString()};}
