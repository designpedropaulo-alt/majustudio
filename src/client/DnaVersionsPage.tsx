import { useEffect, useState } from "react";
import "./intelligence.css";

type Version={id:string;createdAt:string;authorityCount:number;groupCount:number;hasIdentityBoard:boolean};

export function DnaVersionsPage(){
 const[versions,setVersions]=useState<Version[]>([]);const[loading,setLoading]=useState(true);const[busy,setBusy]=useState<string|null>(null);const[error,setError]=useState("");const[notice,setNotice]=useState("");
 async function load(){setLoading(true);try{const r=await fetch("/api/dna/maju/history",{cache:"no-store"});if(!r.ok)throw new Error();setVersions((await r.json() as {history:Version[]}).history??[]);}catch{setError("Não foi possível carregar as versões do DNA.");}finally{setLoading(false);}}
 useEffect(()=>{void load()},[]);
 async function restore(version:Version){if(!window.confirm(`Restaurar a versão de ${date(version.createdAt)}? O estado atual será salvo no histórico antes da restauração.`))return;setBusy(version.id);setError("");setNotice("");try{const r=await fetch(`/api/dna/maju/history/${version.id}/restore`,{method:"POST"});if(!r.ok)throw new Error();setNotice("Versão restaurada. O DNA atual anterior foi preservado no histórico.");await load();}catch{setError("Não foi possível restaurar esta versão do DNA.");}finally{setBusy(null);}}
 return <section className="intelligenceSection"><div className="intelligenceHead"><div><h2>Versões do DNA</h2><p>Snapshots preservados antes de cada alteração. Você pode voltar sem perder o estado atual.</p></div></div>{error&&<div className="errorBanner">{error}</div>}{notice&&<div className="intelligenceNotice">{notice}</div>}{loading?<div className="intelligenceEmpty">Carregando versões…</div>:versions.length===0?<div className="intelligenceEmpty">Nenhuma versão anterior registrada.</div>:<div className="versionList">{versions.map((version,index)=><article className="versionCard" key={version.id}><div><strong>Versão {index+1}</strong><span>{date(version.createdAt)}</span></div><div className="versionStats"><span>{version.authorityCount} imagens</span><span>{version.groupCount}/4 grupos</span><span>{version.hasIdentityBoard?"Identity Board ✓":"Sem board"}</span></div><button className="secondaryButton" type="button" disabled={busy!==null} onClick={()=>void restore(version)}>{busy===version.id?"Restaurando…":"Restaurar"}</button></article>)}</div>}</section>;
}
function date(v:string){const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):v}
