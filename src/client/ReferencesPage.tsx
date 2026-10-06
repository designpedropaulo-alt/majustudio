import { useEffect, useMemo, useState } from "react";
import "./intelligence.css";

type Platform="tiktok"|"instagram"|"youtube"|"other";
type ReferenceProfile={id:string;name:string;handle:string|null;platform:Platform;category:string;profileUrl:string|null;avatarUrl:string|null;bio:string|null;followersCount:number|null;metadataStatus:"fetched"|"fallback"|string;favorite:boolean;createdAt:string;updatedAt:string};
const PLATFORMS:Array<{value:Platform;label:string}>=[{value:"tiktok",label:"TikTok"},{value:"instagram",label:"Instagram"},{value:"youtube",label:"YouTube"},{value:"other",label:"Outro"}];

function fallbackTikTokAvatar(handle:string|null){
 const username=(handle??"").replace(/^@/,"").trim();
 return username ? "https://unavatar.io/tiktok/" + encodeURIComponent(username) : null;
}

function categoryParts(value:string){
 return value.split(",").map(part=>part.trim()).filter(Boolean);
}

function primaryCategory(value:string){
 const first=categoryParts(value)[0];
 if(!first||first.toLowerCase()==="lifestyle") return first||"Outros";
 return first;
}

function tiktokHandle(value:string){
 try{
  const parsed=new URL(value.trim());
  const host=parsed.hostname.toLowerCase().replace(/^www\./,"");
  if(host!=="tiktok.com"&&host!=="m.tiktok.com")return null;
  const match=parsed.pathname.match(/^\/@([A-Za-z0-9._-]{2,64})\/?$/);
  return match?`@${match[1]}`:null;
 }catch{return null;}
}

export function ReferencesPage(){
 const[refs,setRefs]=useState<ReferenceProfile[]>([]);const[query,setQuery]=useState("");const[selectedCategory,setSelectedCategory]=useState("Todas");const[editing,setEditing]=useState<ReferenceProfile|null|"new">(null);const[name,setName]=useState("");const[handle,setHandle]=useState("");const[platform,setPlatform]=useState<Platform>("tiktok");const[category,setCategory]=useState("lifestyle");const[url,setUrl]=useState("");const[profileLink,setProfileLink]=useState("");const[addingProfile,setAddingProfile]=useState(false);const[notice,setNotice]=useState("");const[error,setError]=useState("");
 async function load(){try{const r=await fetch("/api/references",{cache:"no-store"});if(!r.ok)throw new Error();setRefs((await r.json() as {references:ReferenceProfile[]}).references??[]);}catch{setError("Não foi possível carregar as Referências.");}}
 useEffect(()=>{
  let cancelled=false;
  void load();
  async function enrichImportedProfiles(){
   for(let batch=0;batch<8&&!cancelled;batch+=1){
    const r=await fetch("/api/references/enrich-missing",{method:"POST"}).catch(()=>null);
    if(!r?.ok)break;
    const result=await r.json().catch(()=>({})) as {processed?:number;enriched?:number;remaining?:number};
    if(cancelled)break;
    if((result.enriched??0)>0)await load();
    if((result.processed??0)===0||(result.remaining??0)===0)break;
    await new Promise(resolve=>window.setTimeout(resolve,350));
   }
  }
  void enrichImportedProfiles();
  return()=>{cancelled=true};
 },[]);
 const categories=useMemo(()=>{
  const set=new Set<string>();
  for(const ref of refs){
   const parts=categoryParts(ref.category);
   if(parts.length===0)set.add("Outros");
   else for(const part of parts)set.add(part);
  }
  return Array.from(set).sort((a,b)=>{
   if(a==="Outros")return 1;
   if(b==="Outros")return -1;
   return a.localeCompare(b,"pt-BR");
  });
 },[refs]);
 const filtered=useMemo(()=>{
  const q=query.trim().toLowerCase();
  return refs.filter(ref=>{
   const parts=categoryParts(ref.category);
   const normalizedParts=parts.length?parts:["Outros"];
   const categoryMatches=selectedCategory==="Todas"||normalizedParts.includes(selectedCategory);
   const queryMatches=!q||ref.name.toLowerCase().includes(q)||ref.handle?.toLowerCase().includes(q)||ref.category.toLowerCase().includes(q);
   return categoryMatches&&queryMatches;
  });
 },[refs,query,selectedCategory]);
 const grouped=useMemo(()=>{
  const map=new Map<string,ReferenceProfile[]>();
  for(const ref of filtered){
   const key=primaryCategory(ref.category);
   const bucket=map.get(key)??[];
   bucket.push(ref);
   map.set(key,bucket);
  }
  return Array.from(map.entries()).sort(([a],[b])=>{
   if(a==="Outros")return 1;
   if(b==="Outros")return -1;
   return a.localeCompare(b,"pt-BR");
  });
 },[filtered]);
 function openEdit(ref:ReferenceProfile|"new"){setEditing(ref);if(ref==="new"){setName("");setHandle("");setPlatform("tiktok");setCategory("lifestyle");setUrl("");}else{setName(ref.name);setHandle(ref.handle??"");setPlatform(ref.platform);setCategory(ref.category);setUrl(ref.profileUrl??"");}}
 async function addProfileLink(){
  const link=profileLink.trim(), parsedHandle=tiktokHandle(link);
  if(!parsedHandle){setError("Cole o link completo de um perfil do TikTok, por exemplo https://www.tiktok.com/@usuario");return;}
  setAddingProfile(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/references",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({profileUrl:link})});
   const payload=await r.json().catch(()=>({})) as {reference?:ReferenceProfile;duplicate?:boolean};
   if(!r.ok||!payload.reference)throw new Error();
   setProfileLink("");
   setNotice(payload.duplicate?`${parsedHandle} já estava salvo.`:`${parsedHandle} adicionado às Referências.`);
   await load();
  }catch{setError("Não foi possível adicionar esse perfil.");}
  finally{setAddingProfile(false);}
 }
 async function save(){if(!editing||!name.trim())return;const body={name,handle,platform,category,profileUrl:url};const endpoint=editing==="new"?"/api/references":`/api/references/${editing.id}`;const r=await fetch(endpoint,{method:editing==="new"?"POST":"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)});if(!r.ok){setError("Não foi possível salvar a referência.");return;}setEditing(null);await load();}
 async function remove(ref:ReferenceProfile){if(!window.confirm(`Excluir “${ref.name}”?`))return;const r=await fetch(`/api/references/${ref.id}`,{method:"DELETE"});if(r.ok)setRefs(current=>current.filter(item=>item.id!==ref.id));}
 return <section className="intelligenceSection referencesPage"><div className="intelligenceHead"><div><h2>Referências</h2><p>Cole o link de um perfil do TikTok e o Studio monta o card automaticamente.</p></div></div>
 <div className="referenceLinkComposer"><span className="referenceLinkTikTok">♪</span><input value={profileLink} onChange={e=>setProfileLink(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void addProfileLink()}} placeholder="https://www.tiktok.com/@usuario" inputMode="url" autoCapitalize="none" autoCorrect="off"/><button className="primaryButton" type="button" disabled={addingProfile||!profileLink.trim()} onClick={()=>void addProfileLink()}>{addingProfile?"Adicionando…":"Adicionar perfil"}</button></div>
 <div className="intelligenceToolbar"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar nome, @ ou categoria..." /></div>
 <div className="referenceCategoryFilter" role="group" aria-label="Filtrar referências por categoria">
  <button type="button" className={selectedCategory==="Todas"?"active":""} onClick={()=>setSelectedCategory("Todas")}>Todas</button>
  {categories.map(item=><button type="button" key={item} className={selectedCategory===item?"active":""} onClick={()=>setSelectedCategory(item)}>{item}</button>)}
 </div>{error&&<div className="errorBanner">{error}</div>}{notice&&<div className="intelligenceNotice">{notice}</div>}
 {filtered.length===0?<div className="intelligenceEmpty">Nenhuma referência cadastrada ainda.</div>:<div className="referenceCategoryList">{grouped.map(([group,items])=><section className="referenceCategorySection" key={group}><div className="referenceCategoryHead"><div><h3>{group}</h3><span>{items.length} {items.length===1?"perfil":"perfis"}</span></div></div><div className="referenceGrid">{items.map(ref=><article className="referenceCard" key={ref.id}>{ref.profileUrl?<a className="referenceTop referenceTopLink" href={ref.profileUrl} target="_blank" rel="noreferrer"><div className="referenceProfileAvatar">{(ref.avatarUrl||fallbackTikTokAvatar(ref.handle))?<><img src={ref.avatarUrl||fallbackTikTokAvatar(ref.handle)||""} alt="" referrerPolicy="no-referrer" onError={(event)=>{const fallbackUrl=fallbackTikTokAvatar(ref.handle);if(fallbackUrl&&event.currentTarget.src!==fallbackUrl){event.currentTarget.src=fallbackUrl;return;}event.currentTarget.style.display="none";const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.hidden=false}}/><span hidden>{(ref.handle||ref.name).replace(/^@/,"").slice(0,2).toUpperCase()}</span></>:(ref.handle||ref.name).replace(/^@/,"").slice(0,2).toUpperCase()}</div><div className="referenceProfileCopy"><strong>{ref.name}</strong><span>{ref.handle||"sem @"} · TikTok</span>{ref.followersCount!=null&&<em>{new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(ref.followersCount)} seguidores</em>}<div className="referenceCategoryTags">{(categoryParts(ref.category).length?categoryParts(ref.category):["Outros"]).map(tag=><i key={tag}>{tag}</i>)}</div><small>Abrir perfil ↗</small></div></a>:<div className="referenceTop"><div><strong>{ref.name}</strong><span>{ref.handle||"sem @"} · {ref.platform} · {ref.category}</span></div></div>}<div className="referenceActions referenceActionsCompact"><button type="button" onClick={()=>openEdit(ref)}>Editar</button><button className="danger" type="button" onClick={()=>void remove(ref)}>Excluir</button></div></article>)}</div></section>)}</div>}
 {editing&&<div className="modalBackdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null)}}><div className="modal intelligenceModal" role="dialog" aria-modal="true"><h2>{editing==="new"?"Nova referência":"Editar referência"}</h2><div className="intelligenceForm"><label><span>Nome</span><input value={name} onChange={e=>setName(e.target.value)}/></label><label><span>@ / handle</span><input value={handle} onChange={e=>setHandle(e.target.value)}/></label><label><span>Plataforma</span><select value={platform} onChange={e=>setPlatform(e.target.value as Platform)}>{PLATFORMS.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label><label><span>Categoria</span><input value={category} onChange={e=>setCategory(e.target.value)}/></label><label><span>Link do perfil</span><input value={url} onChange={e=>setUrl(e.target.value)}/></label></div><div className="modalActions"><button className="secondaryButton" type="button" onClick={()=>setEditing(null)}>Cancelar</button><button className="primaryButton" type="button" onClick={()=>void save()}>Salvar</button></div></div></div>}
 </section>;
}
