import { Hono } from "hono";

type Bindings={DB:D1Database};
type CountRow={n:number};
type UsageRow={estimated:number|null;actual:number|null;count:number};
type EventRow={id:string;severity:"info"|"warning"|"error";area:string;code:string;project_id:string|null;job_id:string|null;message:string|null;metadata_json:string;created_at:string};
type DayRow={day:string;estimated:number|null;actual:number|null;count:number};

export const operationsRoutes=new Hono<{Bindings:Bindings}>();

async function count(db:D1Database,sql:string){const row=await db.prepare(sql).first<CountRow>();return row?.n??0;}

operationsRoutes.get("/operations/summary",async(c)=>{
 const [queued,running,failed,succeeded,cleanup,errors,usage]=await Promise.all([
  count(c.env.DB,"SELECT COUNT(*) AS n FROM generation_jobs WHERE status='queued'"),
  count(c.env.DB,"SELECT COUNT(*) AS n FROM generation_jobs WHERE status='running'"),
  count(c.env.DB,"SELECT COUNT(*) AS n FROM generation_jobs WHERE status='failed' AND created_at>=datetime('now','-1 day')"),
  count(c.env.DB,"SELECT COUNT(*) AS n FROM generation_jobs WHERE status='succeeded' AND created_at>=datetime('now','-1 day')"),
  count(c.env.DB,"SELECT COUNT(*) AS n FROM storage_cleanup_queue"),
  count(c.env.DB,"SELECT COUNT(*) AS n FROM studio_operation_events WHERE severity='error' AND created_at>=datetime('now','-1 day')"),
  c.env.DB.prepare("SELECT SUM(COALESCE(estimated_credits,0)) AS estimated,SUM(COALESCE(actual_credits,0)) AS actual,COUNT(*) AS count FROM studio_credit_usage WHERE created_at>=datetime('now','-30 day')").first<UsageRow>()
 ]);
 const provider=await c.env.DB.prepare("SELECT provider,credits,fetched_at,updated_at FROM provider_balance_cache ORDER BY updated_at DESC LIMIT 1").first<{provider:string;credits:number;fetched_at:string;updated_at:string}>();
 return c.json({jobs:{queued,running,failed24h:failed,succeeded24h:succeeded},storage:{cleanupPending:cleanup},events:{errors24h:errors},usage30d:{estimated:usage?.estimated??0,actual:usage?.actual??0,count:usage?.count??0},provider:provider?{key:provider.provider,credits:provider.credits,fetchedAt:provider.fetched_at,updatedAt:provider.updated_at}:null});
});

operationsRoutes.get("/operations/events",async(c)=>{
 const severity=c.req.query("severity");const limit=Math.min(100,Math.max(1,Number(c.req.query("limit")||40)));
 const rows=severity==="error"||severity==="warning"||severity==="info"
  ? await c.env.DB.prepare("SELECT id,severity,area,code,project_id,job_id,message,metadata_json,created_at FROM studio_operation_events WHERE severity=?1 ORDER BY created_at DESC LIMIT ?2").bind(severity,limit).all<EventRow>()
  : await c.env.DB.prepare("SELECT id,severity,area,code,project_id,job_id,message,metadata_json,created_at FROM studio_operation_events ORDER BY created_at DESC LIMIT ?1").bind(limit).all<EventRow>();
 return c.json({events:(rows.results??[]).map(row=>({id:row.id,severity:row.severity,area:row.area,code:row.code,projectId:row.project_id,jobId:row.job_id,message:row.message,metadata:safeJson(row.metadata_json),createdAt:row.created_at}))});
});

operationsRoutes.get("/credits/usage",async(c)=>{
 const days=Math.min(90,Math.max(1,Number(c.req.query("days")||30)));
 const rows=await c.env.DB.prepare("SELECT substr(created_at,1,10) AS day,SUM(COALESCE(estimated_credits,0)) AS estimated,SUM(COALESCE(actual_credits,0)) AS actual,COUNT(*) AS count FROM studio_credit_usage WHERE created_at>=datetime('now',?1) GROUP BY substr(created_at,1,10) ORDER BY day DESC").bind(`-${days} day`).all<DayRow>();
 return c.json({days,usage:(rows.results??[]).map(row=>({day:row.day,estimated:row.estimated??0,actual:row.actual??0,count:row.count}))});
});

operationsRoutes.post("/generation-jobs/:id/cancel",async(c)=>{
 const row=await c.env.DB.prepare("SELECT id,status,cancel_requested FROM generation_jobs WHERE id=?1").bind(c.req.param("id")).first<{id:string;status:string;cancel_requested:number}>();
 if(!row)return c.json({error:"job_not_found"},404);
 if(row.status==="succeeded"||row.status==="failed")return c.json({error:"job_already_finished",status:row.status},409);
 if(row.cancel_requested===1)return c.json({ok:true,cancelRequested:true,status:row.status});
 await c.env.DB.prepare("UPDATE generation_jobs SET cancel_requested=1 WHERE id=?1").bind(row.id).run();
 await c.env.DB.prepare("INSERT OR IGNORE INTO studio_operation_events(id,severity,area,code,job_id,message,metadata_json,created_at) VALUES(?1,'warning','generation','cancel_requested',?2,'Cancelamento solicitado','{}',?3)").bind(`cancel-${row.id}`,row.id,new Date().toISOString()).run();
 return c.json({ok:true,cancelRequested:true,status:row.status});
});

function safeJson(raw:string){try{return JSON.parse(raw) as unknown}catch{return null}}
