import { useEffect, useState } from "react";
import "./intelligence.css";

type Summary={jobs:{queued:number;running:number;failed24h:number;succeeded24h:number};storage:{cleanupPending:number};events:{errors24h:number};usage30d:{estimated:number;actual:number;count:number};provider:{key:string;credits:number;fetchedAt:string;updatedAt:string}|null};
type EventItem={id:string;severity:string;area:string;code:string;projectId:string|null;jobId:string|null;message:string|null;createdAt:string};
type UsageDay={day:string;estimated:number;actual:number;count:number};

export function ProductionPage(){
 const[summary,setSummary]=useState<Summary|null>(null);const[events,setEvents]=useState<EventItem[]>([]);const[usage,setUsage]=useState<UsageDay[]>([]);const[error,setError]=useState("");
 async function load(){try{const[s,e,u]=await Promise.all([fetch("/api/operations/summary",{cache:"no-store"}),fetch("/api/operations/events?limit=30",{cache:"no-store"}),fetch("/api/credits/usage?days=30",{cache:"no-store"})]);if(!s.ok||!e.ok||!u.ok)throw new Error();setSummary((await s.json() as Summary));setEvents((await e.json() as {events:EventItem[]}).events??[]);setUsage((await u.json() as {usage:UsageDay[]}).usage??[]);}catch{setError("Não foi possível carregar o painel de produção.");}}
 useEffect(()=>{void load()},[]);
 return <section className="intelligenceSection"><div className="intelligenceHead"><div><h2>Produção</h2><p>Saúde operacional, consumo real/estimado, erros e fila técnica.</p></div><button className="secondaryButton" type="button" onClick={()=>void load()}>Atualizar</button></div>{error&&<div className="errorBanner">{error}</div>}
 {summary&&<><div className="productionMetrics"><Metric label="Sucesso 24h" value={summary.jobs.succeeded24h}/><Metric label="Falhas 24h" value={summary.jobs.failed24h}/><Metric label="Rodando" value={summary.jobs.running}/><Metric label="Cleanup pendente" value={summary.storage.cleanupPending}/><Metric label="Erros 24h" value={summary.events.errors24h}/><Metric label="Uso real 30d" value={credit(summary.usage30d.actual)}/><Metric label="Estimado 30d" value={credit(summary.usage30d.estimated)}/><Metric label="Saldo provider" value={summary.provider?credit(summary.provider.credits):"não conectado"}/></div>
 <div className="productionSplit"><div><h3>Eventos operacionais</h3>{events.length===0?<div className="intelligenceEmpty">Sem eventos registrados.</div>:<div className="operationList">{events.map(event=><div className={`operationRow ${event.severity}`} key={event.id}><span>{event.severity}</span><strong>{event.code}</strong><small>{event.area} · {date(event.createdAt)}{event.jobId?` · job ${event.jobId.slice(0,8)}`:""}</small></div>)}</div>}</div><div><h3>Uso por dia</h3>{usage.length===0?<div className="intelligenceEmpty">Sem consumo registrado.</div>:<div className="usageList">{usage.map(day=><div className="usageRow" key={day.day}><strong>{day.day}</strong><span>{day.count} gerações</span><span>real {credit(day.actual)}</span><span>estimado {credit(day.estimated)}</span></div>)}</div>}</div></div></>}
 </section>;
}
function Metric({label,value}:{label:string;value:string|number}){return <div className="productionMetric"><span>{label}</span><strong>{value}</strong></div>}
function credit(v:number){return Number.isFinite(v)?v.toFixed(2).replace(".",","):"0,00"}
function date(v:string){const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):v}
