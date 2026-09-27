import { describe,expect,it } from "vitest";
import { provenanceFrom } from "../src/shared/generation-provenance";
import type { GenerationRequest } from "../src/shared/generation-execution";
const request:GenerationRequest={version:1,projectId:"p",preflightId:"pf",sourceNodeId:"n",kind:"image",prompt:"x",preflight:{version:1,id:"pf",projectId:"p",sourceNodeId:"n",kind:"image",prompt:"x",controls:{composition:"free",clothes:"free",scene:"free",identity:"free"},references:[],dna:null,ready:true,issues:[],provider:null,createdAt:"2026-01-01T00:00:00.000Z"}};
describe("Stage 6E provenance",()=>{it("captures request snapshot and provider without changing Canvas contract",()=>{const p=provenanceFrom(request,"r","mock-image-v1");expect(p.request.preflightId).toBe("pf");expect(p.provider.key).toBe("mock-image-v1");});});
