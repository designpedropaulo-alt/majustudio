import { useMemo, useRef, useState } from "react";
import "./approved-01.css";
import "./approved-02.css";
import "./approved-03.css";
import "./approved-runtime.css";

type Kind = "image" | "video" | "upload" | "prompt" | "multiref" | "dna";
type Point = { x:number; y:number };
type Node = { id:string; kind:Kind; x:number; y:number; prompt:string; ready?:boolean; loading?:boolean; progress?:number; refs?:number; variants?:number; activeVariant?:number; menu?:boolean };
type Edge = { id:string; source:string; target:string };

type Cat = "imagem"|"videos"|"prompt"|"multiref"|"dna"|"referencias"|"resultados"|"uploads";

const CAT: Array<{key:Cat;icon:string;label:string;kind?:Kind}> = [
  {key:"imagem",icon:"▧",label:"Imagens",kind:"image"},
  {key:"videos",icon:"▶",label:"Vídeos",kind:"video"},
  {key:"prompt",icon:"✎",label:"Texto / Prompt",kind:"prompt"},
  {key:"multiref",icon:"▦",label:"Múltiplas refs",kind:"multiref"},
  {key:"dna",icon:"◎",label:"DNA Maju",kind:"dna"},
  {key:"referencias",icon:"◇",label:"Referências"},
  {key:"resultados",icon:"✦",label:"Resultados"},
  {key:"uploads",icon:"↑",label:"Uploads",kind:"upload"},
];

const SAMPLE = [
  {id:"a1",title:"MAJU editorial 01",type:"Imagem · Resultado gerado",cat:"resultados" as Cat,thumb:"result"},
  {id:"a2",title:"MAJU look 02",type:"Imagem · Biblioteca",cat:"imagem" as Cat,thumb:"img2"},
  {id:"a3",title:"MAJU vertical 03",type:"Imagem · Referência",cat:"referencias" as Cat,thumb:"img3"},
  {id:"a4",title:"Motion fashion 01",type:"Vídeo · Resultado",cat:"videos" as Cat,thumb:"video"},
  {id:"a5",title:"DNA MAJU canônico",type:"Identidade",cat:"dna" as Cat,thumb:"dna"},
  {id:"a6",title:"Upload 01",type:"Imagem · Upload",cat:"uploads" as Cat,thumb:"upload"},
];

function uid(prefix:string){return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,7)}`}
function kindLabel(kind:Kind){return kind==="image"?"Imagem":kind==="video"?"Vídeo":kind==="upload"?"Upload":kind==="prompt"?"Texto / Prompt":kind==="multiref"?"Múltiplas refs":"DNA Maju"}

export function CanvasV42ApprovedPreview(){
  const canvasRef = useRef<HTMLDivElement>(null);
  const [selectorOpen,setSelectorOpen]=useState(false);
  const [cat,setCat]=useState<Cat>("resultados");
  const [search,setSearch]=useState("");
  const [selectedAsset,setSelectedAsset]=useState(SAMPLE[0].id);
  const [mode,setMode]=useState<"image"|"video">("image");
  const [prompt,setPrompt]=useState("");
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [imageRatio,setImageRatio]=useState("1:1");
  const [imageRes,setImageRes]=useState("2K");
  const [imageCount,setImageCount]=useState(3);
  const [videoRatio,setVideoRatio]=useState("9:16");
  const [videoRes,setVideoRes]=useState("720p");
  const [videoDuration,setVideoDuration]=useState("8s");
  const [videoCount,setVideoCount]=useState(3);
  const [nodes,setNodes]=useState<Node[]>([]);
  const [edges,setEdges]=useState<Edge[]>([]);
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [drag,setDrag]=useState<null|{id:string;start:Point;origins:Record<string,Point>}>(null);
  const [connection,setConnection]=useState<null|{source:string;point:Point}>(null);
  const [nodeComposer,setNodeComposer]=useState<null|{id:string;prompt:string;count:number}>(null);
  const [viewer,setViewer]=useState<string|null>(null);
  const [view,setView]=useState({x:0,y:0,zoom:1});

  const assets=useMemo(()=>SAMPLE.filter(a=>(cat==="imagem"?a.type.startsWith("Imagem"):cat==="videos"?a.type.startsWith("Vídeo"):a.cat===cat)).filter(a=>a.title.toLowerCase().includes(search.toLowerCase())),[cat,search]);
  const activeAsset=SAMPLE.find(a=>a.id===selectedAsset)??assets[0]??SAMPLE[0];
  const nodeMap=useMemo(()=>new Map(nodes.map(n=>[n.id,n])),[nodes]);

  function createNode(kind:Kind,x=120+nodes.length*34,y=100+(nodes.length%4)*34){
    const n:Node={id:uid("node"),kind,x,y,prompt:"",ready:kind==="dna",refs:kind==="multiref"?0:undefined};
    setNodes(v=>[...v,n]);setSelected(new Set([n.id]));setSelectorOpen(false);return n;
  }
  function createResult(){
    if(!prompt.trim()) return;
    const n=createNode(mode,90+nodes.length*26,34);
    setNodes(v=>v.map(x=>x.id===n.id?{...x,prompt,loading:true,progress:0}:x));
    setPrompt("");
    let p=0;const timer=window.setInterval(()=>{p=Math.min(100,p+10);setNodes(v=>v.map(x=>x.id===n.id?{...x,progress:p}:x));if(p===100){window.clearInterval(timer);setNodes(v=>v.map(x=>x.id===n.id?{...x,loading:false,ready:true,variants:mode==="image"?imageCount:videoCount,activeVariant:0}:x))}},80);
  }
  function beginDrag(e:React.PointerEvent,n:Node){
    if((e.target as HTMLElement).closest("button,textarea,input")) return;
    e.stopPropagation();
    let s=selected;
    if(e.shiftKey){s=new Set(selected);s.has(n.id)?s.delete(n.id):s.add(n.id);setSelected(s)} else if(!s.has(n.id)){s=new Set([n.id]);setSelected(s)}
    const origins:Record<string,Point>={};nodes.forEach(x=>{if(s.has(x.id))origins[x.id]={x:x.x,y:x.y}});
    setDrag({id:n.id,start:{x:e.clientX,y:e.clientY},origins});(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function moveDrag(e:React.PointerEvent){if(!drag)return;const dx=(e.clientX-drag.start.x)/view.zoom,dy=(e.clientY-drag.start.y)/view.zoom;setNodes(v=>v.map(n=>drag.origins[n.id]?{...n,x:drag.origins[n.id].x+dx,y:drag.origins[n.id].y+dy}:n))}
  function worldPoint(clientX:number,clientY:number){const r=canvasRef.current?.getBoundingClientRect();return{x:(clientX-(r?.left??0)-view.x)/view.zoom,y:(clientY-(r?.top??0)-view.y)/view.zoom}}
  function finishConnection(e:React.PointerEvent){if(!connection)return;const target=(document.elementFromPoint(e.clientX,e.clientY) as HTMLElement|null)?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;if(target&&target!==connection.source)setEdges(v=>v.some(x=>x.source===connection.source&&x.target===target)?v:[...v,{id:uid("edge"),source:connection.source,target}]);setConnection(null)}
  function organize(){let x=40,y=42,row=0;setNodes(v=>v.map(n=>{const w=n.kind==="multiref"&&n.refs?Math.min(500,n.refs<=4?300:390):n.ready||n.kind==="image"||n.kind==="video"||n.kind==="upload"?142:250;if(x+w>900){x=40;y+=row+36;row=0}const out={...n,x,y};x+=w+34;row=Math.max(row,n.kind==="multiref"&&n.refs?330:236);return out}))}
  function onWheel(e:React.WheelEvent){e.preventDefault();if(e.ctrlKey||e.metaKey){const next=Math.max(.35,Math.min(2.2,view.zoom*Math.exp(-e.deltaY*.004)));setView(v=>({...v,zoom:next}))}else setView(v=>({...v,x:v.x-e.deltaX,y:v.y-e.deltaY}))}

  return <>
    <header className="topbar">
      <div className="topLeft"><div className="brand">MAJU<span>STUDIO</span></div><div className="divider"/><div className="project">Projeto / <strong>Nova tela</strong></div></div>
      <div className="topRight"><div className="saveState"><i/>Salvo automaticamente</div><button className="topBtn">Tema</button><button className="topBtn">Créditos</button><button className="topBtn">Voltar</button></div>
    </header>
    <main className="workspace">
      <div ref={canvasRef} className="canvas" onWheel={onWheel} onPointerMove={e=>{moveDrag(e);if(connection)setConnection({...connection,point:worldPoint(e.clientX,e.clientY)})}} onPointerUp={e=>{setDrag(null);finishConnection(e)}} onPointerDown={e=>{if(e.target===e.currentTarget&&!e.shiftKey)setSelected(new Set())}}>
        <svg className="edgeLayer">{edges.map(ed=>{const a=nodeMap.get(ed.source),b=nodeMap.get(ed.target);if(!a||!b)return null;const x1=a.x+142,y1=a.y+118,x2=b.x,y2=b.y+118,dx=Math.max(60,Math.abs(x2-x1)*.5);return <path key={ed.id} className="edgePath" d={`M ${x1} ${y1} C ${x1+dx} ${y1}, ${x2-dx} ${y2}, ${x2} ${y2}`}/>})}{connection&&(()=>{const a=nodeMap.get(connection.source);if(!a)return null;const x1=a.x+142,y1=a.y+118,x2=connection.point.x,y2=connection.point.y,dx=Math.max(60,Math.abs(x2-x1)*.5);return <path className="edgePath draft" d={`M ${x1} ${y1} C ${x1+dx} ${y1}, ${x2-dx} ${y2}, ${x2} ${y2}`}/>})()}</svg>
        <div className="approvedWorld" style={{transform:`translate(${view.x}px,${view.y}px) scale(${view.zoom})`}}>
          {nodes.map(n=>{
            const generated=n.ready&&(n.kind==="image"||n.kind==="video");
            const cls=["node",selected.has(n.id)?"selectedNode":"",n.loading?"resultTile generating":generated?`resultTile ${n.kind==="video"?"videoTile":"imageTile"} ready sameNodeGenerated`:n.kind==="prompt"?"promptNode":n.kind==="multiref"?`multiRefNode ${n.refs?"hasRefsGroup "+(n.refs<=2?"refs2":n.refs<=4?"refs4":n.refs<=6?"refs6":n.refs<=9?"refs9":"refsMany"):""}`:n.kind==="dna"?"standardMedia dnaReady":n.kind==="image"||n.kind==="video"||n.kind==="upload"?"empty manualMedia":""].filter(Boolean).join(" ");
            return <article key={n.id} data-node-id={n.id} className={cls} style={{left:n.x,top:n.y}} onPointerDown={e=>beginDrag(e,n)} onDoubleClick={()=>n.kind==="multiref"&&(n.refs??0)>0&&setViewer(n.id)}>
              <button className="port in"/><button className="port out" onPointerDown={e=>{e.stopPropagation();setConnection({source:n.id,point:worldPoint(e.clientX,e.clientY)});(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}}/>
              {generated||n.loading?<><div className="mediaBadge">{n.kind==="video"?"▶":"▧"}</div><div className="progressPercent">{n.loading?`${n.progress??0}%`:"100%"}</div><div className="mediaToolbar"><button className="mediaToolBtn">♡</button><button className="mediaToolBtn">↩</button><button className="mediaToolBtn" onClick={()=>setNodes(v=>v.map(x=>x.id===n.id?{...x,menu:!x.menu}:x))}>•••</button></div>{n.menu&&<div className="mediaMenu approvedMenu"><button>♡ <span>Favoritar</span></button><button>↩ <span>Reutilizar comando</span></button><hr/><button>⌁ <span>Animar</span></button><button>＋ <span>Incluir no comando</span></button><button>↓ <span>Fazer o download</span></button><button>▣ <span>Copiar</span></button><button>✎ <span>Renomear</span></button><button>⌯ <span>Compartilhar</span></button><hr/><button className="danger">⌫ <span>Mover para a lixeira</span></button></div>}</>:null}
              <div className="nodeHead"><div className="nodeType"><div className="nodeIcon">{n.kind==="video"?"▶":n.kind==="image"?"▧":n.kind==="upload"?"↑":n.kind==="prompt"?"✎":n.kind==="multiref"?"▦":"◎"}</div><div><div className="nodeTitle">{kindLabel(n.kind)}</div><div className="nodeSub">{generated?"RESULTADO":n.ready?"RECURSO":"NODE VAZIO"}</div></div></div><button className="nodeMenu">•••</button></div>
              <div className="nodeBody"><div className={`nodePreview ${generated?"filled":""}`} onClick={()=>{if(n.kind==="image"||n.kind==="video")setNodeComposer({id:n.id,prompt:n.prompt,count:1});if(n.kind==="multiref"&&!n.refs)setNodes(v=>v.map(x=>x.id===n.id?{...x,refs:4}:x))}}>
                {n.kind==="prompt"?<textarea className="promptNodeTextarea" value={n.prompt} placeholder="Digite o prompt aqui..." onChange={e=>setNodes(v=>v.map(x=>x.id===n.id?{...x,prompt:e.target.value}:x))}/>:n.kind==="multiref"?(n.refs?<div className="multiRefGroupWrap"><div className="multiRefGroupHead"><div className="multiRefGroupTitle">Múltiplas refs</div><div className="multiRefGroupCount">{n.refs}</div></div><div className="multiRefGroupGrid">{Array.from({length:n.refs}).map((_,i)=><div key={i} className={`multiRefGroupItem s${i%6+1}`}/>) }<button className="multiRefGroupAddCard" onClick={e=>{e.stopPropagation();setNodes(v=>v.map(x=>x.id===n.id?{...x,refs:(x.refs??0)+1}:x))}}><div className="multiRefGroupAddIcon">＋</div><div>Adicionar</div></button></div></div>:<div className="multiRefUploadLike"><div className="manualEmptyIcon">↑</div><div className="manualEmptyTitle">Múltiplas refs</div><div className="manualEmptySub">Clique para adicionar imagens</div></div>):generated?<><div className={`previewMedia sim${((n.activeVariant??0)%4)+1}`} style={n.ready?{opacity:1}:undefined}/><div className="loadingShell"><div className="loadingBase"/><div className="loadingShimmer"/><div className="progressTrack"><div className="progressBar"/></div><div className="loadingMeta"/></div></>:n.kind==="dna"?<div className="manualEmptyState"><div className="manualEmptyIcon">◎</div><div className="manualEmptyTitle">DNA Maju</div><div className="manualEmptySub">DNA canônico</div></div>:<div className="manualEmptyState"><div className="manualEmptyIcon">{n.kind==="upload"?"↑":n.kind==="image"?"▧":"▶"}</div><div className="manualEmptyTitle">{kindLabel(n.kind)}</div><div className="manualEmptySub">{n.kind==="upload"?"Clique para selecionar arquivo":"Clique para abrir o composer"}</div></div>}
              </div></div>
              {generated&&(n.variants??0)>1&&<><button className="variantBadge">x{n.variants}</button><div className="variantPanel">{Array.from({length:n.variants??0}).map((_,i)=><button key={i} className={`variantThumb sim${i%4+1} ${i===(n.activeVariant??0)?"active":""}`} onClick={()=>setNodes(v=>v.map(x=>x.id===n.id?{...x,activeVariant:i}:x))}/>)}</div></>}
            </article>
          })}
        </div>
        <div className="selectionBox"/><button className="organizeBtn" onClick={organize}>Organizar</button>
      </div>

      <div className={`overlay ${selectorOpen?"open":""}`} onClick={()=>setSelectorOpen(false)}/>
      <section className={`selector ${selectorOpen?"open":""}`}>
        <div className="selectorTop"><button className="projectSelect">Nova tela ▾</button><label className="searchBox">⌕ <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar recursos..."/></label><button className="sortSelect">Recentes ▾</button><button className="closeSel" onClick={()=>setSelectorOpen(false)}>×</button></div>
        <div className="selectorBody"><nav className="categories">{CAT.map((c,i)=><span key={c.key}>{i===5&&<div className="catDivider"/>}<button className={`catBtn ${cat===c.key?"active":""}`} data-kind={c.kind} onClick={()=>{setCat(c.key);if(c.kind&&(c.key==="prompt"||c.key==="multiref"||c.key==="dna"))createNode(c.kind)}}><span className="catIcon">{c.icon}</span>{c.label}</button></span>)}</nav>
          <div className="assetList"><div className="sectionTitle">Recursos <span>{assets.length}</span></div>{assets.map((a,i)=><div key={a.id} className={`asset ${activeAsset.id===a.id?"selected":""}`} onClick={()=>setSelectedAsset(a.id)} onDoubleClick={()=>createNode(a.type.startsWith("Vídeo")?"video":"image")}><div className={`thumb ${a.thumb}`}/><div className="assetMeta"><strong>{a.title}</strong><span>{a.type}</span></div><span className="badge">{i+1}</span></div>)}</div>
          <aside className="previewPane"><div className="previewCard"><div className="previewVisual"/></div><div className="previewInfo"><strong>{activeAsset.title}</strong><span>{activeAsset.type}</span></div><div className="previewActions"><button className="actionBtn" onClick={()=>createNode(activeAsset.type.startsWith("Vídeo")?"video":"image")}>Abrir no Canvas</button><button className="actionBtn primary" onClick={()=>{setPrompt(activeAsset.title);setSelectorOpen(false)}}>Adicionar ao prompt</button></div><div className="uploadRow"><span style={{fontSize:9,color:'#777'}}>Clique para selecionar ou arraste para criar um node pronto.</span><button className="uploadBtn" onClick={()=>createNode("upload")}>Enviar mídia</button></div></aside>
        </div>
      </section>

      <div className="promptDock">
        <div className={`createSettings ${settingsOpen?"open":""}`}>
          <div className="settingsModeTabs"><button className={`settingsChoice ${mode==="image"?"active":""}`} onClick={()=>setMode("image")}>▧ Imagem</button><button className={`settingsChoice ${mode==="video"?"active":""}`} onClick={()=>setMode("video")}>▶ Vídeo</button></div>
          {mode==="image"?<div className="modeSpecific"><div className="settingsBlock"><div className="settingsLabel">Modelo</div><button className="modelSelectBtn"><span>MAJU Image · Flux Pro</span><span>⌄</span></button></div><div className="settingsBlock"><div className="settingsLabel">Proporção</div><div className="settingsSegment cols3">{["1:1","4:5","9:16"].map(v=><button key={v} className={`settingsChoice ${imageRatio===v?"active":""}`} onClick={()=>setImageRatio(v)}>{v}</button>)}</div></div><div className="settingsBlock"><div className="settingsLabel">Resolução</div><div className="settingsSegment cols3">{["1K","2K","4K"].map(v=><button key={v} className={`settingsChoice ${imageRes===v?"active":""}`} onClick={()=>setImageRes(v)}>{v}</button>)}</div></div><div className="settingsBlock"><div className="settingsLabel">Variações</div><div className="settingsSegment cols4">{[1,2,3,4].map(v=><button key={v} className={`settingsChoice ${imageCount===v?"active":""}`} onClick={()=>setImageCount(v)}>x{v}</button>)}</div></div></div>:<div className="modeSpecific"><div className="settingsBlock"><div className="settingsLabel">Modelo</div><button className="modelSelectBtn"><span>MAJU Motion · Kling</span><span>⌄</span></button></div><div className="settingsBlock"><div className="settingsLabel">Formato</div><div className="settingsSegment cols2">{["16:9","9:16"].map(v=><button key={v} className={`settingsChoice ${videoRatio===v?"active":""}`} onClick={()=>setVideoRatio(v)}>{v}</button>)}</div></div><div className="settingsBlock"><div className="settingsLabel">Resolução</div><div className="settingsSegment cols2">{["540p","720p"].map(v=><button key={v} className={`settingsChoice ${videoRes===v?"active":""}`} onClick={()=>setVideoRes(v)}>{v}</button>)}</div></div><div className="settingsBlock"><div className="settingsLabel">Duração</div><div className="settingsSegment cols4">{["4s","6s","8s","10s"].map(v=><button key={v} className={`settingsChoice ${videoDuration===v?"active":""}`} onClick={()=>setVideoDuration(v)}>{v}</button>)}</div></div><div className="settingsBlock"><div className="settingsLabel">Variações</div><div className="settingsSegment cols4">{[1,2,3,4].map(v=><button key={v} className={`settingsChoice ${videoCount===v?"active":""}`} onClick={()=>setVideoCount(v)}>x{v}</button>)}</div></div></div>}
          <div className="settingsFooter"><div className="creditText">A geração vai usar <strong>{mode==="image"?imageCount*6:videoCount*8} créditos</strong></div><button className="settingsDone" onClick={()=>setSettingsOpen(false)}>Pronto</button></div>
        </div>
        <div className="promptBox"><textarea className="promptInput" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="O que você quer criar?"/><div className="promptBottom"><div className="promptLeft"><button className={`roundBtn ${selectorOpen?"active":""}`} onClick={()=>setSelectorOpen(v=>!v)}>＋</button><div className="modeSwitch"><button className={`switchBtn ${mode==="image"?"active":""}`} onClick={()=>setMode("image")}>Imagem</button><button className={`switchBtn ${mode==="video"?"active":""}`} onClick={()=>setMode("video")}>Vídeo</button></div></div><div className="promptRight"><button className={`modeBtn ${settingsOpen?"open":""}`} onClick={()=>setSettingsOpen(v=>!v)}><span className="summaryIcon">{mode==="image"?"▧":"▶"}</span><span>{mode==="image"?`Imagem · ${imageRatio} · ${imageRes}`:`Vídeo · ${videoRatio} · ${videoRes} · ${videoDuration}`}</span><span className="summarySep">·</span><span className="summaryCount"><span>◫</span><span>x{mode==="image"?imageCount:videoCount}</span></span></button><button className={`sendBtn ${prompt.trim()?"ready":""}`} onClick={createResult}>→</button></div></div></div>
      </div>

      <div className={`nodeComposer ${nodeComposer?"open":""}`}>{nodeComposer&&<div className="nodeComposerBox"><div className="nodeComposerTop"><div className="nodeComposerType">{nodeMap.get(nodeComposer.id)?.kind==="video"?"▶ Vídeo":"▧ Imagem"}</div><button className="nodeComposerClose" onClick={()=>setNodeComposer(null)}>×</button></div><textarea className="nodeComposerInput" value={nodeComposer.prompt} onChange={e=>setNodeComposer({...nodeComposer,prompt:e.target.value})} placeholder="Descreva a imagem que você quer criar..."/><div className="nodeComposerBottom"><div className="nodeComposerLeft"><div className="nodeTypeChip">{nodeMap.get(nodeComposer.id)?.kind==="video"?"▶ Vídeo":"▧ Imagem"}</div></div><div className="nodeComposerRight"><button className="nodeSettingsBtn">Configurações</button><button className={`nodeGenerateArrow ${nodeComposer.prompt.trim()?"ready":""}`} onClick={()=>{setNodes(v=>v.map(x=>x.id===nodeComposer.id?{...x,prompt:nodeComposer.prompt,loading:true,progress:0}:x));setNodeComposer(null)}}>→</button></div></div></div>}</div>
      {viewer&&<div className="groupViewerOverlay open" onClick={e=>e.target===e.currentTarget&&setViewer(null)}><div className="groupViewer"><div className="groupViewerHead"><div className="groupViewerTitle">Múltiplas referências</div><button className="groupViewerClose" onClick={()=>setViewer(null)}>×</button></div><div className="groupViewerGrid">{Array.from({length:nodeMap.get(viewer)?.refs??0}).map((_,i)=><div key={i} className={`groupViewerItem s${i%6+1}`}/>)}</div></div></div>}
    </main>
  </>
}
