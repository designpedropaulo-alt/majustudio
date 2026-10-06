import { useEffect, useMemo, useState } from "react";
import type { LibraryAsset } from "../shared/library";
import "./intelligence.css";

type Platform="tiktok"|"instagram"|"youtube"|"other";
type RefAsset={id:string;name:string;kind:string;mimeType:string;createdAt:string;url:string};
type ReferenceProfile={id:string;name:string;handle:string|null;platform:Platform;category:string;profileUrl:string|null;avatarUrl:string|null;bio:string|null;followersCount:number|null;metadataStatus:"fetched"|"fallback"|string;favorite:boolean;createdAt:string;updatedAt:string;assets:RefAsset[]};
const PLATFORMS:Array<{value:Platform;label:string}>=[{value:"tiktok",label:"TikTok"},{value:"instagram",label:"Instagram"},{value:"youtube",label:"YouTube"},{value:"other",label:"Outro"}];

function fallbackTikTokAvatar(handle:string|null){
 const username=(handle??"").replace(/^@/,"").trim();
 return username ? "https://unavatar.io/tiktok/" + encodeURIComponent(username) : null;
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
 const[refs,setRefs]=useState<ReferenceProfile[]>([]);const[assets,setAssets]=useState<LibraryAsset[]>([]);const[query,setQuery]=useState("");const[favorites,setFavorites]=useState(false);const[editing,setEditing]=useState<ReferenceProfile|null|"new">(null);const[assetProfile,setAssetProfile]=useState<ReferenceProfile|null>(null);const[name,setName]=useState("");const[handle,setHandle]=useState("");const[platform,setPlatform]=useState<Platform>("tiktok");const[category,setCategory]=useState("lifestyle");const[url,setUrl]=useState("");const[assetId,setAssetId]=useState("");const[profileLink,setProfileLink]=useState("");const[addingProfile,setAddingProfile]=useState(false);const[notice,setNotice]=useState("");const[error,setError]=useState("");
 async function load(){try{const[r,a]=await Promise.all([fetch("/api/references",{cache:"no-store"}),fetch("/api/library",{cache:"no-store"})]);if(!r.ok||!a.ok)throw new Error();setRefs((await r.json() as {references:ReferenceProfile[]}).references??[]);setAssets((await a.json() as {assets:LibraryAsset[]}).assets??[]);}catch{setError("Não foi possível carregar as Referências.");}}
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
 const filtered=useMemo(()=>{const q=query.trim().toLowerCase();return refs.filter(ref=>(!favorites||ref.favorite)&&(!q||ref.name.toLowerCase().includes(q)||ref.handle?.toLowerCase().includes(q)||ref.category.toLowerCase().includes(q)))},[refs,query,favorites]);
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
 async function toggle(ref:ReferenceProfile){const r=await fetch(`/api/references/${ref.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({favorite:!ref.favorite})});if(r.ok)setRefs(current=>current.map(item=>item.id===ref.id?{...item,favorite:!item.favorite}:item));}
 async function remove(ref:ReferenceProfile){if(!window.confirm(`Excluir “${ref.name}”?`))return;const r=await fetch(`/api/references/${ref.id}`,{method:"DELETE"});if(r.ok)setRefs(current=>current.filter(item=>item.id!==ref.id));}
 async function addAsset(){if(!assetProfile||!assetId)return;const r=await fetch(`/api/references/${assetProfile.id}/assets`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({assetId})});if(r.ok){setAssetProfile(null);setAssetId("");await load();}}
 async function detach(profileId:string,id:string){const r=await fetch(`/api/references/${profileId}/assets/${id}`,{method:"DELETE"});if(r.ok)await load();}
 return <section className="intelligenceSection referencesPage"><div className="intelligenceHead"><div><h2>Referências</h2><p>Cole o link de um perfil do TikTok e o Studio monta o card automaticamente.</p></div><div><button className={`secondaryButton ${favorites?"active":""}`} type="button" onClick={()=>setFavorites(v=>!v)}>★ Favoritos</button></div></div>
 <div className="referenceLinkComposer"><span className="referenceLinkTikTok">♪</span><input value={profileLink} onChange={e=>setProfileLink(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void addProfileLink()}} placeholder="https://www.tiktok.com/@usuario" inputMode="url" autoCapitalize="none" autoCorrect="off"/><button className="primaryButton" type="button" disabled={addingProfile||!profileLink.trim()} onClick={()=>void addProfileLink()}>{addingProfile?"Adicionando…":"Adicionar perfil"}</button></div>
 <div className="intelligenceToolbar"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar nome, @ ou categoria..." /></div>{error&&<div className="errorBanner">{error}</div>}{notice&&<div className="intelligenceNotice">{notice}</div>}
 {filtered.length===0?<div className="intelligenceEmpty">Nenhuma referência cadastrada ainda.</div>:<div className="referenceGrid">{filtered.map(ref=><article className="referenceCard" key={ref.id}>{ref.profileUrl?<a className="referenceTop referenceTopLink" href={ref.profileUrl} target="_blank" rel="noreferrer"><div className="referenceProfileAvatar">{(ref.avatarUrl||fallbackTikTokAvatar(ref.handle))?<><img src={ref.avatarUrl||fallbackTikTokAvatar(ref.handle)||""} alt="" referrerPolicy="no-referrer" onError={(event)=>{event.currentTarget.style.display="none";const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.hidden=false}}/><span hidden>{(ref.handle||ref.name).replace(/^@/,"").slice(0,2).toUpperCase()}</span></>:(ref.handle||ref.name).replace(/^@/,"").slice(0,2).toUpperCase()}</div><div><strong>{ref.name}</strong><span>{ref.handle||"sem @"} · TikTok</span>{ref.followersCount!=null&&<em>{new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(ref.followersCount)} seguidores</em>}<small>Abrir perfil ↗</small></div></a>:<div className="referenceTop"><div><strong>{ref.name}</strong><span>{ref.handle||"sem @"} · {ref.platform} · {ref.category}</span></div></div>}{ref.assets.length?<div className="referenceAssets">{ref.assets.slice(0,4).map(asset=><div className="referenceAsset" key={asset.id}>{asset.mimeType.startsWith("video/")?<video src={asset.url} muted/>:<img src={asset.url} alt={asset.name}/>}<button type="button" onClick={()=>void detach(ref.id,asset.id)}>×</button></div>)}</div>:<div className="referenceAssetEmpty">Sem mídias vinculadas</div>}<div className="referenceActions"><button type="button" onClick={()=>void toggle(ref)}>{ref.favorite?"★ Favorito":"☆ Favoritar"}</button><button type="button" onClick={()=>{setAssetProfile(ref);setAssetId(assets[0]?.id??"")}}>Adicionar mídia</button><button type="button" onClick={()=>openEdit(ref)}>Editar</button><button className="danger" type="button" onClick={()=>void remove(ref)}>Excluir</button></div></article>)}</div>}
 {editing&&<div className="modalBackdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null)}}><div className="modal intelligenceModal" role="dialog" aria-modal="true"><h2>{editing==="new"?"Nova referência":"Editar referência"}</h2><div className="intelligenceForm"><label><span>Nome</span><input value={name} onChange={e=>setName(e.target.value)}/></label><label><span>@ / handle</span><input value={handle} onChange={e=>setHandle(e.target.value)}/></label><label><span>Plataforma</span><select value={platform} onChange={e=>setPlatform(e.target.value as Platform)}>{PLATFORMS.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label><label><span>Categoria</span><input value={category} onChange={e=>setCategory(e.target.value)}/></label><label><span>Link do perfil</span><input value={url} onChange={e=>setUrl(e.target.value)}/></label></div><div className="modalActions"><button className="secondaryButton" type="button" onClick={()=>setEditing(null)}>Cancelar</button><button className="primaryButton" type="button" onClick={()=>void save()}>Salvar</button></div></div></div>}
 {assetProfile&&<div className="modalBackdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setAssetProfile(null)}}><div className="modal intelligenceModal" role="dialog" aria-modal="true"><h2>Adicionar mídia</h2><p>{assetProfile.name}</p><select className="intelligenceSelect" value={assetId} onChange={e=>setAssetId(e.target.value)}>{assets.map(asset=><option value={asset.id} key={asset.id}>{asset.name} · {asset.kind}</option>)}</select><div className="modalActions"><button className="secondaryButton" type="button" onClick={()=>setAssetProfile(null)}>Cancelar</button><button className="primaryButton" disabled={!assetId} type="button" onClick={()=>void addAsset()}>Adicionar</button></div></div></div>}
 </section>;
}
