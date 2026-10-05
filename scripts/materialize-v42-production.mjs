import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const EXPECTED_SHA256 = "b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e";
const EXPECTED_BYTES = 129801;
const RUNTIME_VERSION = "v42-real-resources-20261005-4";

const root = process.cwd();
const outputPath = resolve(root, process.argv[2] || "dist/canvas-v42-preview.html");

const encoded = [0, 1, 2]
  .map((index) => readFileSync(resolve(root, `public/v42-approved/source-0${index}.b64`), "utf8").replace(/\s+/g, ""))
  .join("");
const sourceBytes = gunzipSync(Buffer.from(encoded, "base64"));
const actualSha256 = createHash("sha256").update(sourceBytes).digest("hex");
if (sourceBytes.byteLength !== EXPECTED_BYTES) throw new Error(`v42_source_size_mismatch:${sourceBytes.byteLength}`);
if (actualSha256 !== EXPECTED_SHA256) throw new Error(`v42_source_hash_mismatch:${actualSha256}`);

let html = sourceBytes.toString("utf8");

const connectedResourceGuard = `
<script>
(() => {
  const projectId = new URLSearchParams(location.search).get('projectId')?.trim();
  if (projectId) document.documentElement.classList.add('v42-resource-boot');
})();
<\/script>
<style>
html.v42-resource-boot #assetList { visibility: hidden !important; }
html.v42-resource-boot #previewVisual { visibility: hidden !important; }
html.v42-resource-boot #openCanvas,
html.v42-resource-boot #addPrompt { pointer-events: none !important; opacity: .45 !important; }
</style>`;
if (!html.includes("</head>")) throw new Error("v42_head_missing");
html = html.replace("</head>", `${connectedResourceGuard}\n</head>`);

const promptDragSource = "      || node.classList.contains('standardMedia')\n      || node.classList.contains('promptNode')\n      || node.classList.contains('multiRefNode'))\n      ? preview\n      : head;";
const promptDragPatched = "      || node.classList.contains('standardMedia')\n      || node.classList.contains('multiRefNode'))\n      ? preview\n      : head;";
if (!html.includes(promptDragSource)) throw new Error("v42_prompt_drag_patch_target_missing");
html = html.replace(promptDragSource, promptDragPatched);

const sampleAssetsSource = `const assets = [
  {id:'a1',name:'MAJU editorial 01',type:'image',cat:'imagens',origin:'Resultado gerado',cls:''},
  {id:'a2',name:'MAJU close-up',type:'image',cat:'imagens',origin:'Upload',cls:'img2'},
  {id:'a3',name:'Look praia 03',type:'image',cat:'referencias',origin:'Referência',cls:'img3'},
  {id:'v1',name:'Motion teste 05s',type:'video',cat:'videos',origin:'Resultado gerado',cls:'video'},
  {id:'d1',name:'DNA MAJU canônico',type:'dna',cat:'dna',origin:'Personagem',cls:'dna'},
  {id:'r1',name:'Referência pose lateral',type:'image',cat:'referencias',origin:'Referência',cls:'ref'},
  {id:'o1',name:'Resultado campanha 01',type:'image',cat:'resultados',origin:'Resultado gerado',cls:'result'},
  {id:'u1',name:'upload_look_azul.png',type:'upload',cat:'uploads',origin:'Upload',cls:'upload'}
];`;
if (!html.includes(sampleAssetsSource)) throw new Error("v42_sample_assets_patch_target_missing");
// Keep the canonical demo array intact only long enough for the approved script to initialize.
// Connected mode hides it before first paint, clears it synchronously at the end of the script,
// and reveals the resource UI only after the real Library/DNA payload is applied.
html = html.replace(
  '<strong id="previewTitle">MAJU editorial 01</strong>',
  '<strong id="previewTitle">Carregando recursos reais…</strong>',
);
html = html.replace(
  '<span id="previewType">Imagem · Resultado gerado</span>',
  '<span id="previewType"></span>',
);

const demoSend = "send.addEventListener('click', runGenerationDemo);";
const demoNode = "nodeGenerateArrow.addEventListener('click',()=>{";
if (!html.includes(demoSend)) throw new Error("v42_demo_send_target_missing");
if (!html.includes(demoNode)) throw new Error("v42_demo_node_target_missing");
html = html.replace(demoSend, "/* production: generation is bound by croqui-runtime */");
html = html.replace(demoNode, "if(false) nodeGenerateArrow.addEventListener('click',()=>{");
html = html.replace("    let refs=[];", "    let refs=Array.isArray(def.refs)?[...def.refs]:[];");

const runtimeExposure = `
assets.splice(0,assets.length);
selected=null;
list.replaceChildren();
previewVisual.replaceChildren();
previewVisual.removeAttribute('style');
previewTitle.textContent='Carregando recursos reais…';
previewType.textContent='';
window.__V42_CROQUI_API__ = {
  clearCanvas(){
    canvas.querySelectorAll('.node').forEach(node=>node.remove());
    edges.forEach(edge=>edge.path?.remove());
    edges=[];
    edgeLayer.querySelectorAll('path').forEach(path=>path.remove());
    manualConfigs.clear();
    nodeVariants.clear();
    selectedNodes.clear();
    nodeCounter=1;
  },
  setAssets(next){
    list.replaceChildren();
    assets.splice(0,assets.length,...next);
    selected=assets[0]||null;
    if(selected) selectAsset(selected,false);
    else {
      previewVisual.replaceChildren();
      previewVisual.removeAttribute('style');
      previewTitle.textContent='Nenhum recurso real disponível';
      previewType.textContent='';
    }
    render();
    const data=filtered();
    [...list.querySelectorAll('.asset')].forEach((el,index)=>{
      const item=data[index];
      const thumb=el.querySelector('.thumb');
      if(item?.url && thumb){
        thumb.style.backgroundImage=\`url("\${item.url.replace(/"/g,'%22')}")\`;
        thumb.style.backgroundSize='cover';
        thumb.style.backgroundPosition='center';
      }
    });
    document.documentElement.classList.remove('v42-resource-boot');
  },
  createRuntimeNode(def,x,y,id){
    const node=createNode(def,x,y);
    const previousId=node.id;
    if(id && id!==previousId){
      if(manualConfigs.has(previousId)){
        const value=manualConfigs.get(previousId);
        manualConfigs.delete(previousId);
        manualConfigs.set(id,value);
      }
      if(nodeVariants.has(previousId)){
        const value=nodeVariants.get(previousId);
        nodeVariants.delete(previousId);
        nodeVariants.set(id,value);
      }
      node.id=id;
    }
    return node;
  },
  createRuntimeEdge(sourceId,targetId,id){
    const source=document.getElementById(sourceId);
    const target=document.getElementById(targetId);
    if(!source||!target||source===target) return;
    const path=svgEl('path',{class:'edgePath',id:id||\`edge_\${edgeCounter++}\`});
    edgeLayer.appendChild(path);
    edges.push({source,target,path});
    updateEdges();
  },
  getEdges(){
    return edges.filter(edge=>edge.source?.id&&edge.target?.id).map(edge=>({id:edge.path?.id||\`edge_\${Math.random()}\`,source:edge.source.id,target:edge.target.id}));
  },
  getCreateState(){
    return {mode:currentCreateMode,prompt:prompt.value,config:{...createConfig[currentCreateMode]}};
  },
  getManualConfig(nodeId){
    const value=manualConfigs.get(nodeId);
    return value?{...value}:null;
  },
  getActiveManualNodeId(){ return activeManualNode?.id||null; },
  closeManualComposer(){ closeManualComposer(); },
  showToast,
  setBusy(busy){
    isGenerating=busy;
    send.classList.toggle('loading',busy);
    send.classList.toggle('ready',!busy);
  },
  resolveNode(nodeId,results){
    const node=document.getElementById(nodeId);
    if(!node||!results?.length) return;
    const type=node.dataset.type;
    const preview=node.querySelector('.nodePreview');
    if(!preview) return;
    node.classList.remove('empty','manualMedia','standardMedia','uploadReady','dnaReady','generating');
    node.classList.add('mediaOnly','resultTile','sameNodeGenerated','ready');
    node.classList.toggle('imageTile',type==='image');
    node.classList.toggle('videoTile',type==='video');
    preview.classList.add('filled',type);
    if(!node.querySelector('.mediaToolbar')) node.insertAdjacentHTML('beforeend',buildMediaToolbarHTML());
    if(results.length>1 && !node.querySelector('.nodeVariantToggle')){
      const variants=results.map((_,index)=>({index:index+1,cls:\`sim\${(index%4)+1}\`,active:index===results.length-1}));
      nodeVariants.set(node.id,variants);
      node.insertAdjacentHTML('beforeend',\`<button class="nodeVariantToggle" type="button">x\${results.length}</button>\`);
      node.insertAdjacentHTML('beforeend',buildVariantPanelHTML(variants));
      bindVariantPanel(node);
    }
    bindQuickActions(node);
  },
  decorateMedia(nodeId,result){
    if(!result?.assetUrl) return;
    const node=document.getElementById(nodeId);
    const preview=node?.querySelector('.nodePreview');
    if(!preview) return;
    preview.innerHTML='';
    const media=document.createElement(result.mediaKind==='video'?'video':'img');
    media.src=result.assetUrl;
    media.style.width='100%';
    media.style.height='100%';
    media.style.objectFit='cover';
    media.style.display='block';
    if(media.tagName==='VIDEO'){
      media.muted=true;
      media.loop=true;
      media.playsInline=true;
    }
    preview.appendChild(media);
  }
};
`;

const lowerHtml = html.toLowerCase();
const bodyCloseIndex = lowerHtml.lastIndexOf("</body>");
const mainScriptAnchor = lowerHtml.indexOf("let currentcat='recentes';");
const scriptCloseIndex = mainScriptAnchor >= 0 ? lowerHtml.indexOf("</script>", mainScriptAnchor) : -1;
if (mainScriptAnchor < 0 || scriptCloseIndex < 0 || bodyCloseIndex < 0 || scriptCloseIndex > bodyCloseIndex) {
  throw new Error("v42_runtime_injection_target_missing");
}

html = html.slice(0, scriptCloseIndex)
  + runtimeExposure
  + html.slice(scriptCloseIndex, bodyCloseIndex)
  + `\n<script type="module" src="/assets/croqui-runtime.js?v=${RUNTIME_VERSION}"><\/script>\n`
  + html.slice(bodyCloseIndex);

if (html.includes("Carregando croqui v42 aprovado…")) throw new Error("v42_boot_loader_leaked_into_production");
if (html.includes('fetch("/v42-approved/source-')) throw new Error("v42_runtime_source_fetch_leaked_into_production");
if (!html.includes(sampleAssetsSource)) throw new Error("v42_canonical_init_assets_missing");
if (!html.includes("assets.splice(0,assets.length);")) throw new Error("v42_demo_assets_not_cleared_after_init");
if (!html.includes("v42-resource-boot")) throw new Error("v42_connected_resource_guard_missing");
if (!html.includes("document.documentElement.classList.remove('v42-resource-boot');")) throw new Error("v42_connected_resource_guard_release_missing");
if (!html.includes("window.__V42_CROQUI_API__")) throw new Error("v42_runtime_api_missing");
if (!html.includes(`/assets/croqui-runtime.js?v=${RUNTIME_VERSION}`)) throw new Error("v42_connected_runtime_missing");

if (!existsSync(dirname(outputPath))) mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, html, "utf8");
console.log(`PASS: materialized production Canvas v42 -> ${outputPath}`);
