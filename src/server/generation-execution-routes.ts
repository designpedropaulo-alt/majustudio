import { Hono } from "hono";
import { parseCanvasBoard, type CanvasBoard, type CanvasNode } from "../shared/canvas";
import type { GenerationPreflightSnapshot } from "../shared/generation";
import type { GenerationJob, GenerationRequest, GenerationResult } from "../shared/generation-execution";
import { provenanceFrom } from "../shared/generation-provenance";
import { identityPlanFromPreflight } from "../shared/identity-execution";
import { sanitizeImageControls } from "../shared/image-generation-controls";
import { getImageProvider } from "./generation-providers";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };
type PreflightRow = { snapshot_json: string };
type JobRow = { id:string;project_id:string;preflight_id:string;source_node_id:string;kind:GenerationJob["kind"];status:GenerationJob["status"];idempotency_key:string;provider_key:string|null;error_code:string|null;created_at:string;started_at:string|null;finished_at:string|null };
type ResultRow = { id:string;job_id:string;project_id:string;source_node_id:string;result_node_id:string;mime_type:string;size_bytes:number;width:number|null;height:number|null;created_at:string };

export const generationExecutionRoutes = new Hono<{ Bindings: Bindings }>();
const jobDto=(r:JobRow):GenerationJob=>({id:r.id,projectId:r.project_id,preflightId:r.preflight_id,sourceNodeId:r.source_node_id,kind:r.kind,status:r.status,idempotencyKey:r.idempotency_key,providerKey:r.provider_key,errorCode:r.error_code,createdAt:r.created_at,startedAt:r.started_at,finishedAt:r.finished_at});
const resultDto=(r:ResultRow):GenerationResult=>({id:r.id,jobId:r.job_id,projectId:r.project_id,sourceNodeId:r.source_node_id,resultNodeId:r.result_node_id,assetUrl:`/api/generation-results/${r.id}/media`,mimeType:r.mime_type,sizeBytes:r.size_bytes,width:r.width,height:r.height,createdAt:r.created_at});

async function run(env:Bindings, jobId:string, request:GenerationRequest) {
  const startedAt=new Date().toISOString();
  const provider=getImageProvider();
  const controls=sanitizeImageControls(request.preflight.controls);
  const identity=identityPlanFromPreflight(request.preflight);
  await env.DB.prepare("UPDATE generation_jobs SET status='running',provider_key=?2,started_at=?3 WHERE id=?1").bind(jobId,provider.key,startedAt).run();
  let key:string|null=null;
  try {
    const output=await provider.generate(request); const resultId=crypto.randomUUID(); const resultNodeId=crypto.randomUUID();
    key=`generation-results/${request.projectId}/${jobId}/${resultId}.png`;
    await env.MEDIA.put(key,output.bytes,{httpMetadata:{contentType:output.mimeType}});
    const canvasRow=await env.DB.prepare("SELECT board_json FROM project_canvases WHERE project_id=?1").bind(request.projectId).first<{board_json:string}>();
    const board=canvasRow?parseCanvasBoard(JSON.parse(canvasRow.board_json)):null; if(!board) throw new Error("canvas_not_saved");
    const source=board.nodes.find(n=>n.id===request.sourceNodeId); if(!source) throw new Error("source_node_not_found");
    const node:CanvasNode={id:resultNodeId,kind:"result_image",x:source.x+360,y:source.y,title:"Resultado imagem",text:"",composition:"free",clothes:"free",scene:"free",identity:"free",assetId:resultId,assetUrl:`/api/generation-results/${resultId}/media`,assetMediaKind:"image",runId:jobId,runStatus:"completed",progress:100,stage:"Concluído"};
    const next:CanvasBoard={...board,nodes:[...board.nodes,node],edges:[...board.edges,{id:crypto.randomUUID(),source:request.sourceNodeId,target:resultNodeId,role:"result"}]};
    const finishedAt=new Date().toISOString();
    const parameters={controls,identity};
    const provenance=provenanceFrom(request,resultId,provider.key,parameters);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO generation_results(id,job_id,project_id,source_node_id,result_node_id,r2_key,mime_type,size_bytes,width,height,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)").bind(resultId,jobId,request.projectId,request.sourceNodeId,resultNodeId,key,output.mimeType,output.bytes.byteLength,output.width,output.height,JSON.stringify({...output.metadata,identityAuthority:identity.authority}),finishedAt),
      env.DB.prepare("INSERT INTO generation_provenance(result_id,request_json,preflight_json,dna_json,references_json,provider_key,provider_model,parameters_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)").bind(resultId,JSON.stringify(provenance.request),JSON.stringify(request.preflight),provenance.dna?JSON.stringify(provenance.dna):null,JSON.stringify(provenance.references),provenance.provider.key,provenance.provider.model,JSON.stringify(provenance.parameters),provenance.createdAt),
      env.DB.prepare("UPDATE project_canvases SET board_json=?2,version=2,updated_at=?3 WHERE project_id=?1").bind(request.projectId,JSON.stringify(next),finishedAt),
      env.DB.prepare("UPDATE generation_jobs SET status='succeeded',finished_at=?2 WHERE id=?1").bind(jobId,finishedAt),
    ]);
  } catch(error) {
    if(key) await env.MEDIA.delete(key).catch(()=>{}); const finishedAt=new Date().toISOString(); const code=error instanceof Error?error.message:"generation_failed";
    await env.DB.prepare("UPDATE generation_jobs SET status='failed',error_code=?2,finished_at=?3 WHERE id=?1").bind(jobId,code,finishedAt).run(); throw error;
  }
}

generationExecutionRoutes.post("/generation-jobs",async c=>{
  const body:{preflightId?:unknown;idempotencyKey?:unknown}=await c.req.json().catch(()=>({}));
  if(typeof body.preflightId!=="string"||typeof body.idempotencyKey!=="string"||!body.idempotencyKey.trim()) return c.json({error:"invalid_generation_request"},400);
  const row=await c.env.DB.prepare("SELECT snapshot_json FROM generation_preflights WHERE id=?1").bind(body.preflightId).first<PreflightRow>(); if(!row) return c.json({error:"preflight_not_found"},404);
  let preflight:GenerationPreflightSnapshot; try{preflight=JSON.parse(row.snapshot_json) as GenerationPreflightSnapshot;}catch{return c.json({error:"invalid_preflight_snapshot"},500);}
  if(!preflight.ready) return c.json({error:"preflight_not_ready",issues:preflight.issues},409); if(preflight.kind!=="image") return c.json({error:"kind_not_supported_yet"},409);
  const existing=await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE project_id=?1 AND idempotency_key=?2").bind(preflight.projectId,body.idempotencyKey).first<JobRow>();
  if(existing){const rr=await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(existing.id).first<ResultRow>();return c.json({job:jobDto(existing),result:rr?resultDto(rr):null,reused:true});}
  const id=crypto.randomUUID(),now=new Date().toISOString(); const request:GenerationRequest={version:1,projectId:preflight.projectId,preflightId:preflight.id,sourceNodeId:preflight.sourceNodeId,kind:preflight.kind,prompt:preflight.prompt,preflight};
  await c.env.DB.prepare("INSERT INTO generation_jobs(id,project_id,preflight_id,source_node_id,kind,status,idempotency_key,request_json,created_at) VALUES(?1,?2,?3,?4,?5,'queued',?6,?7,?8)").bind(id,preflight.projectId,preflight.id,preflight.sourceNodeId,preflight.kind,body.idempotencyKey,JSON.stringify(request),now).run();
  try{await run(c.env,id,request);}catch{}
  const job=await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE id=?1").bind(id).first<JobRow>(); const rr=await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(id).first<ResultRow>(); return c.json({job:jobDto(job!),result:rr?resultDto(rr):null,reused:false},job?.status==="succeeded"?201:500);
});

generationExecutionRoutes.get("/generation-jobs/:id",async c=>{const row=await c.env.DB.prepare("SELECT * FROM generation_jobs WHERE id=?1").bind(c.req.param("id")).first<JobRow>();if(!row)return c.json({error:"job_not_found"},404);const rr=await c.env.DB.prepare("SELECT * FROM generation_results WHERE job_id=?1").bind(row.id).first<ResultRow>();return c.json({job:jobDto(row),result:rr?resultDto(rr):null});});
generationExecutionRoutes.get("/generation-results/:id/media",async c=>{const row=await c.env.DB.prepare("SELECT r2_key,mime_type FROM generation_results WHERE id=?1").bind(c.req.param("id")).first<{r2_key:string;mime_type:string}>();if(!row)return c.json({error:"result_not_found"},404);const obj=await c.env.MEDIA.get(row.r2_key);if(!obj)return c.json({error:"result_blob_not_found"},404);return new Response(obj.body,{headers:{"Content-Type":row.mime_type,"Cache-Control":"private, max-age=31536000, immutable"}});});
