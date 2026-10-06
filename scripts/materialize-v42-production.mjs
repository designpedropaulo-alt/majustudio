import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const EXPECTED_SHA256 = "b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e";
const EXPECTED_BYTES = 129801;
const root = process.cwd();
const builtRuntimePath = resolve(root, "dist/assets/croqui-runtime.js");
const runtimeVersionInput = existsSync(builtRuntimePath)
  ? readFileSync(builtRuntimePath)
  : Buffer.from([
      "src/client/canvas-v42/croqui/bootstrap.ts",
      "src/client/canvas-v42/croqui/connected-runtime.ts",
      "src/client/canvas-v42/croqui/runtime-bridge.ts",
      "src/client/canvas-v42/canvas-v42-resources.ts",
      "src/client/canvas-v42/v42-generation-config.ts",
      "public/v42-approved/runtime-exposure.js.txt",
    ].map((file) => readFileSync(resolve(root, file), "utf8")).join("\n"));
const RUNTIME_VERSION = createHash("sha256").update(runtimeVersionInput).digest("hex").slice(0, 16);
const outputPath = resolve(root, process.argv[2] || "dist/canvas-v42-preview.html");
const runtimeExposure = readFileSync(resolve(root, "public/v42-approved/runtime-exposure.js.txt"), "utf8");

const encoded = [0, 1, 2]
  .map((index) => readFileSync(resolve(root, `public/v42-approved/source-0${index}.b64`), "utf8").replace(/\s+/g, ""))
  .join("");
const sourceBytes = gunzipSync(Buffer.from(encoded, "base64"));
const actualSha256 = createHash("sha256").update(sourceBytes).digest("hex");
if (sourceBytes.byteLength !== EXPECTED_BYTES) throw new Error(`v42_source_size_mismatch:${sourceBytes.byteLength}`);
if (actualSha256 !== EXPECTED_SHA256) throw new Error(`v42_source_hash_mismatch:${actualSha256}`);
let html = sourceBytes.toString("utf8");

const connectedResourceGuard = `
<script>(()=>{const projectId=new URLSearchParams(location.search).get('projectId')?.trim();if(projectId)document.documentElement.classList.add('v42-resource-boot');})();<\/script>
<style>
html.v42-resource-boot #assetList,html.v42-resource-boot #previewVisual{visibility:hidden!important}
html.v42-resource-boot #openCanvas,html.v42-resource-boot #addPrompt{pointer-events:none!important;opacity:.45!important}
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
const bootstrapAssetsSource = `const assets = [
  {id:'__v42_bootstrap__',name:'',type:'image',cat:'imagens',origin:'',cls:''}
];`;
if (!html.includes(sampleAssetsSource)) throw new Error("v42_sample_assets_patch_target_missing");
html = html.replace(sampleAssetsSource, bootstrapAssetsSource);
html = html.replace('<strong id="previewTitle">MAJU editorial 01</strong>', '<strong id="previewTitle">Carregando recursos reais…</strong>');
html = html.replace('<span id="previewType">Imagem · Resultado gerado</span>', '<span id="previewType"></span>');

const runtimeOwnedListenerTargets = ["send", "nodeGenerateArrow", "modeSummary", "nodeSettingsBtn"];
for (const target of runtimeOwnedListenerTargets) {
  const pattern = new RegExp(`\\b${target}\\.addEventListener\\((['"])click\\1,`, "g");
  const matches = html.match(pattern) ?? [];
  if (!matches.length) throw new Error(`v42_runtime_owned_listener_missing:${target}`);
  html = html.replace(pattern, (match) => `if(false) ${match}`);
}

const runtimeOwnedOnclickTargets = ["openCanvas", "addPrompt", "uploadBtn"];
for (const target of runtimeOwnedOnclickTargets) {
  const pattern = new RegExp(`document\\.getElementById\\((['"])${target}\\1\\)\\.onclick\\s*=`, "g");
  const matches = html.match(pattern) ?? [];
  if (!matches.length) throw new Error(`v42_runtime_owned_onclick_missing:${target}`);
  html = html.replace(pattern, (match) => `if(false) ${match}`);
}


const canonicalQuickActionsSource = "function bindQuickActions(node){ const toolbar=node.querySelector('.mediaToolbar'); const menu=node.querySelector('.mediaMenu'); if(!toolbar || !menu) return; toolbar.addEventListener('pointerdown',e=>e.stopPropagation()); menu.addEventListener('pointerdown',e=>e.stopPropagation()); toolbar.querySelectorAll('.mediaToolBtn').forEach(btn=>{ btn.addEventListener('click',e=>{ e.stopPropagation(); const tool=btn.dataset.tool; if(tool==='menu'){ document.querySelectorAll('.node.menuOpen').forEach(n=>{ if(n!==node) n.classList.remove('menuOpen'); }); node.classList.toggle('menuOpen'); return; } if(tool==='favorite') showToast('Favoritado'); if(tool==='reuse') showToast('Comando reutilizado'); }); }); menu.querySelectorAll('.mediaMenuItem').forEach(btn=>{ btn.addEventListener('click',e=>{ e.stopPropagation(); const action=btn.dataset.menu; if(action==='favorite') showToast('Favoritado'); if(action==='reuse') showToast('Comando reutilizado'); if(action==='animate') showToast('Preparando animação'); if(action==='addPrompt') showToast('Incluído no comando'); if(action==='download') showToast('Download simulado'); if(action==='copy') showToast('Mídia copiada'); if(action==='rename') showToast('Renomear'); if(action==='share') showToast('Compartilhar'); if(action==='delete') showToast('Movido para a lixeira'); node.classList.remove('menuOpen'); }); }); }";
const connectedQuickActions = "function bindQuickActions(node){ const toolbar=node.querySelector('.mediaToolbar'); const menu=node.querySelector('.mediaMenu'); if(!toolbar || !menu) return; toolbar.addEventListener('pointerdown',e=>e.stopPropagation()); menu.addEventListener('pointerdown',e=>e.stopPropagation()); toolbar.querySelectorAll('.mediaToolBtn').forEach(btn=>{ btn.addEventListener('click',e=>{ const tool=btn.dataset.tool; if(tool==='menu'){ e.stopPropagation(); document.querySelectorAll('.node.menuOpen').forEach(n=>{ if(n!==node) n.classList.remove('menuOpen'); }); node.classList.toggle('menuOpen'); } }); }); menu.querySelectorAll('.mediaMenuItem').forEach(btn=>{ btn.addEventListener('click',()=>{ node.classList.remove('menuOpen'); }); }); }";
if (!html.includes(canonicalQuickActionsSource)) throw new Error("v42_legacy_quick_actions_missing");
html = html.replace(canonicalQuickActionsSource, connectedQuickActions);

const manualMediaUploadSource = "node.querySelector('.nodePreview')?.addEventListener('click',e=>{ if(node.classList.contains('dragging')) return; if(node.dataset.justDragged==='1') return; e.stopPropagation(); if(type==='upload'){ showToast('Upload simulado'); return; } openManualComposer(node); });";
const manualMediaUploadReplacement = "if(type!=='upload') node.querySelector('.nodePreview')?.addEventListener('click',e=>{ if(node.classList.contains('dragging')) return; if(node.dataset.justDragged==='1') return; e.stopPropagation(); openManualComposer(node); });";
if (!html.includes(manualMediaUploadSource)) throw new Error("v42_legacy_node_upload_handler_missing");
html = html.replace(manualMediaUploadSource, manualMediaUploadReplacement);

const multiRefRemoveSource = "btn.addEventListener('click',e=>{ e.stopPropagation(); const idx = Number(btn.dataset.index); refs.splice(idx,1); renderRefs(); showToast(`Referência removida · ${refs.length}`); });";
const multiRefAddSource = "addCard?.addEventListener('click',e=>{ e.stopPropagation(); refs.push({id:`ref_${Date.now()}_${refs.length}`}); renderRefs(); showToast(`Referência adicionada · ${refs.length}`); });";
const multiRefPreviewSource = "node.querySelector('.nodePreview')?.addEventListener('click',e=>{ if(node.classList.contains('dragging') || node.dataset.justDragged==='1') return; if(e.target.closest('.multiRefGroupAddCard') || e.target.closest('.multiRefGroupRemove')) return; if(refs.length===0){ e.stopPropagation(); refs.push({id:`ref_${Date.now()}_${refs.length}`}); renderRefs(); showToast(`Referência adicionada · ${refs.length}`); } });";
for (const [label, source] of [
  ["remove", multiRefRemoveSource],
  ["add", multiRefAddSource],
  ["preview", multiRefPreviewSource],
]) {
  if (!html.includes(source)) throw new Error(`v42_legacy_multiref_${label}_handler_missing`);
  html = html.replace(source, `/* production: multiref ${label} is bound by croqui-runtime */`);
}


function replaceCanonicalHandler(name, pattern, replacement) {
  const matches = html.match(pattern) ?? [];
  if (matches.length !== 1) throw new Error("v42_" + name + "_match_count:" + matches.length);
  html = html.replace(pattern, replacement);
}

replaceCanonicalHandler(
  "legacy_manual_upload_handler",
  /node\.querySelector\('\.nodePreview'\)\?\.addEventListener\('click',e=>\{[\s\S]{0,360}?if\(type==='upload'\)\{[\s\S]{0,120}?showToast\('Upload simulado'\);[\s\S]{0,180}?openManualComposer\(node\);[\s\S]{0,40}?\}\);/g,
  "node.querySelector('.nodePreview')?.addEventListener('click',e=>{ if(type==='upload') return; if(node.classList.contains('dragging')) return; if(node.dataset.justDragged==='1') return; e.stopPropagation(); openManualComposer(node); });",
);

replaceCanonicalHandler(
  "legacy_quick_toolbar_handler",
  /toolbar\.querySelectorAll\('\.mediaToolBtn'\)\.forEach\(btn=>\{[\s\S]{0,900}?if\(tool==='reuse'\)\s*showToast\('Comando reutilizado'\);[\s\S]{0,80}?\}\);/g,
  "toolbar.querySelectorAll('.mediaToolBtn').forEach(btn=>{ btn.addEventListener('click',e=>{ const tool=btn.dataset.tool; if(tool==='menu'){ e.stopPropagation(); document.querySelectorAll('.node.menuOpen').forEach(n=>{ if(n!==node) n.classList.remove('menuOpen'); }); node.classList.toggle('menuOpen'); return; } }); });",
);

replaceCanonicalHandler(
  "legacy_quick_menu_handler",
  /menu\.querySelectorAll\('\.mediaMenuItem'\)\.forEach\(btn=>\{[\s\S]{0,1400}?if\(action==='delete'\)\s*showToast\('Movido para a lixeira'\);[\s\S]{0,120}?node\.classList\.remove\('menuOpen'\);[\s\S]{0,80}?\}\);/g,
  "menu.querySelectorAll('.mediaMenuItem').forEach(btn=>{ btn.addEventListener('click',()=>{ node.classList.remove('menuOpen'); }); });",
);

replaceCanonicalHandler(
  "legacy_multiref_remove_handler",
  /preview\.querySelectorAll\('\.multiRefGroupRemove'\)\.forEach\(btn=>\{[\s\S]{0,700}?showToast\(`Referência removida · \$\{refs\.length\}`\);[\s\S]{0,80}?\}\);/g,
  "preview.querySelectorAll('.multiRefGroupRemove').forEach(btn=>{ btn.addEventListener('pointerdown',e=>e.stopPropagation()); btn.addEventListener('click',()=>{}); });",
);

replaceCanonicalHandler(
  "legacy_multiref_add_handler",
  /const addCard=preview\.querySelector\('\.multiRefGroupAddCard'\);[\s\S]{0,600}?showToast\(`Referência adicionada · \$\{refs\.length\}`\);[\s\S]{0,80}?\}\);/g,
  "const addCard=preview.querySelector('.multiRefGroupAddCard'); addCard?.addEventListener('pointerdown',e=>e.stopPropagation()); addCard?.addEventListener('click',()=>{});",
);

replaceCanonicalHandler(
  "legacy_multiref_preview_handler",
  /node\.querySelector\('\.nodePreview'\)\?\.addEventListener\('click',e=>\{[\s\S]{0,700}?showToast\(`Referência adicionada · \$\{refs\.length\}`\);[\s\S]{0,120}?\}\s*\}\);/g,
  "node.querySelector('.nodePreview')?.addEventListener('click',()=>{});",
);

html = html.replace("    let refs=[];", "    let refs=Array.isArray(def.refs)?[...def.refs]:[];");

const lowerHtml = html.toLowerCase();
const bodyCloseIndex = lowerHtml.lastIndexOf("</body>");
const mainScriptAnchor = lowerHtml.indexOf("let currentcat='recentes';");
const scriptCloseIndex = mainScriptAnchor >= 0 ? lowerHtml.indexOf("</script>", mainScriptAnchor) : -1;
if (mainScriptAnchor < 0 || scriptCloseIndex < 0 || bodyCloseIndex < 0 || scriptCloseIndex > bodyCloseIndex) {
  throw new Error("v42_runtime_injection_target_missing");
}
html = html.slice(0, scriptCloseIndex)
  + html.slice(scriptCloseIndex, bodyCloseIndex)
  + `\n<script>\n${runtimeExposure}\n<\/script>\n`
  + `\n<script type="module" src="/assets/croqui-runtime.js?v=${RUNTIME_VERSION}"><\/script>\n`
  + html.slice(bodyCloseIndex);

if (html.includes("Carregando croqui v42 aprovado…")) throw new Error("v42_boot_loader_leaked_into_production");
if (html.includes('fetch("/v42-approved/source-')) throw new Error("v42_runtime_source_fetch_leaked_into_production");
if (html.includes(sampleAssetsSource)) throw new Error("v42_demo_assets_leaked_into_production");
if (!html.includes("__v42_bootstrap__")) throw new Error("v42_bootstrap_asset_missing");
if (!html.includes("assets.splice(0,assets.length);")) throw new Error("v42_bootstrap_not_cleared_after_init");
if (!html.includes("selected=null;")) throw new Error("v42_demo_selection_not_cleared_after_init");
if (!html.includes("v42-resource-boot")) throw new Error("v42_connected_resource_guard_missing");
if (!html.includes("document.documentElement.classList.remove('v42-resource-boot');")) throw new Error("v42_connected_resource_guard_release_missing");
if (!html.includes("window.__V42_CROQUI_API__")) throw new Error("v42_runtime_api_missing");
if (!html.includes("getSelectedAsset()")) throw new Error("v42_resource_selection_contract_missing");
if (!html.includes("categories.includes(currentCat)")) throw new Error("v42_multi_category_filter_missing");
if (!html.includes("clearResourceSelection")) throw new Error("v42_empty_category_selection_guard_missing");
if (!html.includes("paintResourcePreview")) throw new Error("v42_real_resource_preview_missing");
if (!html.includes(`/assets/croqui-runtime.js?v=${RUNTIME_VERSION}`)) throw new Error("v42_connected_runtime_missing");

if (!existsSync(dirname(outputPath))) mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, html, "utf8");
console.log(`PASS: materialized production Canvas v42 -> ${outputPath}`);
