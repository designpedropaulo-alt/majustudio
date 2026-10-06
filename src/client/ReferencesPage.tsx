import { useEffect, useMemo, useState } from "react";
import "./intelligence.css";

type Platform="tiktok"|"instagram"|"youtube"|"other";
type ReferenceProfile={
  id:string;
  name:string;
  handle:string|null;
  platform:Platform;
  category:string;
  profileUrl:string|null;
  avatarUrl:string|null;
  bio:string|null;
  followersCount:number|null;
  metadataStatus:"fetched"|"fallback"|string;
  collection:"brasil"|"internacional";
  country:string|null;
  favorite:boolean;
  createdAt:string;
  updatedAt:string;
};

const PLATFORMS:Array<{value:Platform;label:string}>=[
  {value:"tiktok",label:"TikTok"},
  {value:"instagram",label:"Instagram"},
  {value:"youtube",label:"YouTube"},
  {value:"other",label:"Outro"},
];

function fallbackTikTokAvatar(handle:string|null){
  const username=(handle??"").replace(/^@/,"").trim();
  return username ? "https://unavatar.io/tiktok/" + encodeURIComponent(username) : null;
}

function categoryParts(value:string){
  return value.split(",").map(part=>part.trim()).filter(Boolean);
}

function formatFollowers(value:number|null){
  if(value==null)return "Seguidores não informados";
  return new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(value)+" seguidores";
}

type SortMode="relevant"|"followers_desc"|"followers_asc"|"name";

export function ReferencesPage(){
  const[refs,setRefs]=useState<ReferenceProfile[]>([]);
  const[collection,setCollection]=useState<"brasil"|"internacional">("brasil");
  const[query,setQuery]=useState("");
  const[selectedCategory,setSelectedCategory]=useState("Todas");
  const[followerRange,setFollowerRange]=useState("all");
  const[sortMode,setSortMode]=useState<SortMode>("relevant");
  const[editing,setEditing]=useState<ReferenceProfile|null|"new">(null);
  const[name,setName]=useState("");
  const[handle,setHandle]=useState("");
  const[platform,setPlatform]=useState<Platform>("tiktok");
  const[category,setCategory]=useState("lifestyle");
  const[url,setUrl]=useState("");
  const[profileLink,setProfileLink]=useState("");
  const[addingProfile,setAddingProfile]=useState(false);
  const[notice,setNotice]=useState("");
  const[error,setError]=useState("");

  async function load(){
    try{
      const r=await fetch(`/api/references?collection=${collection}`,{cache:"no-store"});
      if(!r.ok)throw new Error();
      setRefs((await r.json() as {references:ReferenceProfile[]}).references??[]);
    }catch{
      setError("Não foi possível carregar as Referências.");
    }
  }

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
  },[collection]);

  const categories=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const ref of refs){
      const parts=categoryParts(ref.category);
      if(parts.length===0)counts.set("Outros",(counts.get("Outros")??0)+1);
      else for(const part of parts)counts.set(part,(counts.get(part)??0)+1);
    }
    return Array.from(counts.entries()).sort(([a],[b])=>{
      if(a==="Outros")return 1;
      if(b==="Outros")return -1;
      return a.localeCompare(b,"pt-BR");
    });
  },[refs]);

  const filtered=useMemo(()=>{
    const q=query.trim().toLowerCase();
    const result=refs.filter(ref=>{
      const parts=categoryParts(ref.category);
      const normalizedParts=parts.length?parts:["Outros"];
      const categoryMatches=selectedCategory==="Todas"||normalizedParts.includes(selectedCategory);
      const queryMatches=!q
        ||ref.name.toLowerCase().includes(q)
        ||ref.handle?.toLowerCase().includes(q)
        ||ref.category.toLowerCase().includes(q);
      const followers=ref.followersCount??0;
      const followerMatches=followerRange==="all"
        ||(followerRange==="under50"&&followers<50_000)
        ||(followerRange==="50to200"&&followers>=50_000&&followers<200_000)
        ||(followerRange==="200to500"&&followers>=200_000&&followers<500_000)
        ||(followerRange==="500plus"&&followers>=500_000);
      return categoryMatches&&queryMatches&&followerMatches;
    });

    return [...result].sort((a,b)=>{
      if(sortMode==="followers_desc")return (b.followersCount??-1)-(a.followersCount??-1);
      if(sortMode==="followers_asc")return (a.followersCount??Number.MAX_SAFE_INTEGER)-(b.followersCount??Number.MAX_SAFE_INTEGER);
      if(sortMode==="name")return a.name.localeCompare(b.name,"pt-BR");
      return 0;
    });
  },[refs,query,selectedCategory,followerRange,sortMode]);

  function openEdit(ref:ReferenceProfile|"new"){
    setEditing(ref);
    if(ref==="new"){
      setName("");
      setHandle("");
      setPlatform("tiktok");
      setCategory("lifestyle");
      setUrl("");
    }else{
      setName(ref.name);
      setHandle(ref.handle??"");
      setPlatform(ref.platform);
      setCategory(ref.category);
      setUrl(ref.profileUrl??"");
    }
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

  async function addProfileLink(){
    const link=profileLink.trim(),parsedHandle=tiktokHandle(link);
    if(!parsedHandle){
      setError("Cole o link completo de um perfil do TikTok, por exemplo https://www.tiktok.com/@usuario");
      return;
    }
    setAddingProfile(true);
    setError("");
    setNotice("");
    try{
      const r=await fetch("/api/references",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({profileUrl:link,collection})});
      const payload=await r.json().catch(()=>({})) as {reference?:ReferenceProfile;duplicate?:boolean};
      if(!r.ok||!payload.reference)throw new Error();
      setProfileLink("");
      setNotice(payload.duplicate?`${parsedHandle} já estava salvo.`:`${parsedHandle} adicionado às Referências.`);
      await load();
    }catch{
      setError("Não foi possível adicionar esse perfil.");
    }finally{
      setAddingProfile(false);
    }
  }

  async function save(){
    if(!editing||!name.trim())return;
    const body={name,handle,platform,category,profileUrl:url,collection};
    const endpoint=editing==="new"?"/api/references":`/api/references/${editing.id}`;
    const r=await fetch(endpoint,{method:editing==="new"?"POST":"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
    if(!r.ok){setError("Não foi possível salvar a referência.");return;}
    setEditing(null);
    await load();
  }

  async function remove(ref:ReferenceProfile){
    if(!window.confirm(`Excluir “${ref.name}”?`))return;
    const r=await fetch(`/api/references/${ref.id}`,{method:"DELETE"});
    if(r.ok)setRefs(current=>current.filter(item=>item.id!==ref.id));
  }

  function clearFilters(){
    setQuery("");
    setSelectedCategory("Todas");
    setFollowerRange("all");
    setSortMode("relevant");
  }

  return <section className="referencesSelectedLayout">
    <aside className="referencesSidebar">
      <div className="referencesSidebarBlock">
        <div className="referencesSidebarTitle">Categorias</div>
        <button type="button" className={selectedCategory==="Todas"?"active":""} onClick={()=>setSelectedCategory("Todas")}>
          <span>Todos</span><b>{refs.length}</b>
        </button>
        {categories.map(([item,count])=><button type="button" key={item} className={selectedCategory===item?"active":""} onClick={()=>setSelectedCategory(item)}>
          <span>{item}</span><b>{count}</b>
        </button>)}
      </div>

      <div className="referencesSidebarDivider"/>

      <div className="referencesSidebarBlock referencesExtraFilters">
        <div className="referencesSidebarTitle">Filtros adicionais</div>
        <label>
          <span>Faixa de seguidores</span>
          <select value={followerRange} onChange={e=>setFollowerRange(e.target.value)}>
            <option value="all">Todas</option>
            <option value="under50">Até 50 mil</option>
            <option value="50to200">50 a 200 mil</option>
            <option value="200to500">200 a 500 mil</option>
            <option value="500plus">500 mil+</option>
          </select>
        </label>
      </div>

      <button className="referencesClearFilters" type="button" onClick={clearFilters}>Limpar filtros</button>
    </aside>

    <main className="referencesMain">
      <div className="referencesCollectionTabs" role="tablist" aria-label="Coleção de referências">
        <button type="button" className={collection==="brasil"?"active":""} onClick={()=>{setCollection("brasil");setSelectedCategory("Todas");}}>Brasil</button>
        <button type="button" className={collection==="internacional"?"active":""} onClick={()=>{setCollection("internacional");setSelectedCategory("Todas");}}>Internacionais</button>
      </div>

      <div className="referencesMainHead">
        <div>
          <h2>{collection==="internacional"?"Referências · Internacionais":"Referências · Brasil"}</h2>
          <p>{collection==="internacional"?"Criadores internacionais selecionados para inspiração, formatos, looks, rotina e fitness.":"Explore criadores do TikTok para se inspirar, analisar estilos e encontrar referências para seus projetos."}</p>
        </div>
        <div className="referencesSearchSort">
          <label className="referencesSearch">
            <span>⌕</span>
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar criadores, nichos ou palavras-chave..." />
          </label>
          <select value={sortMode} onChange={e=>setSortMode(e.target.value as SortMode)} aria-label="Ordenar referências">
            <option value="relevant">Mais relevantes</option>
            <option value="followers_desc">Mais seguidores</option>
            <option value="followers_asc">Menos seguidores</option>
            <option value="name">Nome A–Z</option>
          </select>
        </div>
      </div>

      <div className="referencesTopFilters" role="group" aria-label="Filtrar referências por categoria">
        <button type="button" className={selectedCategory==="Todas"?"active":""} onClick={()=>setSelectedCategory("Todas")}>Todos</button>
        {categories.map(([item])=><button type="button" key={item} className={selectedCategory===item?"active":""} onClick={()=>setSelectedCategory(item)}>{item}</button>)}
      </div>

      <div className="referenceLinkComposer referencesSelectedComposer">
        <span className="referenceLinkTikTok">♪</span>
        <input value={profileLink} onChange={e=>setProfileLink(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void addProfileLink()}} placeholder="Adicionar perfil: https://www.tiktok.com/@usuario" inputMode="url" autoCapitalize="none" autoCorrect="off"/>
        <button className="primaryButton" type="button" disabled={addingProfile||!profileLink.trim()} onClick={()=>void addProfileLink()}>{addingProfile?"Adicionando…":"Adicionar perfil"}</button>
      </div>

      {error&&<div className="errorBanner">{error}</div>}
      {notice&&<div className="intelligenceNotice">{notice}</div>}

      {filtered.length===0
        ?<div className="intelligenceEmpty">Nenhuma referência encontrada com esses filtros.</div>
        :<div className="referencesVisualGrid">
          {filtered.map(ref=>{
            const imageUrl=ref.avatarUrl||fallbackTikTokAvatar(ref.handle);
            const initials=(ref.handle||ref.name).replace(/^@/,"").slice(0,2).toUpperCase();
            return <article className="referencesVisualCard" key={ref.id}>
              <a className="referencesVisualMedia" href={ref.profileUrl??"#"} target="_blank" rel="noreferrer" aria-label={`Abrir ${ref.handle??ref.name} no TikTok`}>
                {imageUrl?<><img src={imageUrl} alt="" referrerPolicy="no-referrer" onError={(event)=>{
                  const fallback=fallbackTikTokAvatar(ref.handle);
                  if(fallback&&event.currentTarget.src!==fallback){event.currentTarget.src=fallback;return;}
                  event.currentTarget.style.display="none";
                  const replacement=event.currentTarget.nextElementSibling as HTMLElement|null;
                  if(replacement)replacement.hidden=false;
                }}/><span className="referencesVisualFallback" hidden>{initials}</span></>:<span className="referencesVisualFallback">{initials}</span>}
              </a>
              <div className="referencesVisualInfo">
                <strong>{ref.name}</strong>
                <span>{ref.handle||"sem @"} · TikTok{ref.country?` · ${ref.country}`:""}</span>
                <small>{formatFollowers(ref.followersCount)}</small>
                <div className="referenceCategoryTags">
                  {(categoryParts(ref.category).length?categoryParts(ref.category):["Outros"]).slice(0,3).map(tag=><i key={tag}>{tag}</i>)}
                </div>
                <div className="referencesVisualActions">
                  <a href={ref.profileUrl??"#"} target="_blank" rel="noreferrer">Ver perfil ↗</a>
                  <button type="button" onClick={()=>openEdit(ref)}>Editar</button>
                  <button className="danger" type="button" onClick={()=>void remove(ref)}>Excluir</button>
                </div>
              </div>
            </article>;
          })}
        </div>}
    </main>

    {editing&&<div className="modalBackdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null)}}>
      <div className="modal intelligenceModal" role="dialog" aria-modal="true">
        <h2>{editing==="new"?"Nova referência":"Editar referência"}</h2>
        <div className="intelligenceForm">
          <label><span>Nome</span><input value={name} onChange={e=>setName(e.target.value)}/></label>
          <label><span>@ / handle</span><input value={handle} onChange={e=>setHandle(e.target.value)}/></label>
          <label><span>Plataforma</span><select value={platform} onChange={e=>setPlatform(e.target.value as Platform)}>{PLATFORMS.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
          <label><span>Categoria</span><input value={category} onChange={e=>setCategory(e.target.value)}/></label>
          <label><span>Link do perfil</span><input value={url} onChange={e=>setUrl(e.target.value)}/></label>
        </div>
        <div className="modalActions">
          <button className="secondaryButton" type="button" onClick={()=>setEditing(null)}>Cancelar</button>
          <button className="primaryButton" type="button" onClick={()=>void save()}>Salvar</button>
        </div>
      </div>
    </div>}
  </section>;
}
