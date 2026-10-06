import fs from "node:fs";
import vm from "node:vm";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

function approvedHtml() {
  const encoded = [0,1,2]
    .map((i)=>fs.readFileSync(`public/v42-approved/source-0${i}.b64`,"utf8").replace(/\s+/g,""))
    .join("");
  return gunzipSync(Buffer.from(encoded,"base64")).toString("utf8");
}

function elementStub() {
  return {
    textContent:"",
    disabled:false,
    style:{},
    dataset:{},
    classList:{ add(){}, remove(){}, toggle(){} },
    replaceChildren(){},
    removeAttribute(){},
    appendChild(){},
    querySelectorAll(){ return []; },
    querySelector(){ return null; },
    insertAdjacentHTML(){},
  };
}

function exposureContext(withNamedPreviewGlobals) {
  const previewVisual = elementStub();
  const previewTitle = elementStub();
  const previewType = elementStub();
  const ctx = {
    assets:[{id:"boot",name:"",type:"image",cat:"imagens",origin:"",cls:""}],
    selected:null,
    list:elementStub(),
    pVisual:previewVisual,
    pTitle:previewTitle,
    pType:previewType,
    search:{value:""},
    currentCat:"recentes",
    selectAsset(){},
    render(){},
    createNode(){ return elementStub(); },
    canvas:elementStub(),
    edges:[],
    edgeLayer:elementStub(),
    manualConfigs:new Map(),
    nodeVariants:new Map(),
    selectedNodes:new Set(),
    nodeCounter:1,
    edgeCounter:1,
    svgEl(){ return elementStub(); },
    updateEdges(){},
    currentCreateMode:"image",
    prompt:{value:""},
    createConfig:{image:{}},
    activeManualNode:null,
    closeManualComposer(){},
    showToast(){},
    isGenerating:false,
    send:elementStub(),
    buildMediaToolbarHTML(){ return ""; },
    buildVariantPanelHTML(){ return ""; },
    bindVariantPanel(){},
    bindQuickActions(){},
    document:{
      documentElement:{classList:{remove(){}}},
      getElementById(){ return elementStub(); },
      createElement(){ return elementStub(); },
    },
  };
  ctx.window = ctx;
  if (withNamedPreviewGlobals) {
    ctx.previewVisual = previewVisual;
    ctx.previewTitle = previewTitle;
    ctx.previewType = previewType;
  }
  return vm.createContext(ctx);
}

describe("v42 bootstrap root-cause diagnostic", () => {
  it("proves runtime exposure depends on browser named-element globals instead of canonical aliases", () => {
    const source = approvedHtml();
    const lower = source.toLowerCase();
    const anchor = lower.indexOf("let currentcat='recentes';");
    const open = lower.lastIndexOf("<script", anchor);
    const openEnd = source.indexOf(">", open) + 1;
    const close = lower.indexOf("</script>", anchor);
    const mainCode = source.slice(openEnd, close);
    const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt","utf8");

    expect(mainCode).toContain("const pTitle=document.getElementById('previewTitle');");
    expect(mainCode).toContain("const pType=document.getElementById('previewType');");
    expect(mainCode).toContain("const pVisual=document.getElementById('previewVisual');");
    expect(mainCode).not.toMatch(/\\b(?:const|let|var)\\s+previewVisual\\b/);
    expect(mainCode).not.toMatch(/\\b(?:const|let|var)\\s+previewTitle\\b/);
    expect(mainCode).not.toMatch(/\\b(?:const|let|var)\\s+previewType\\b/);

    const withoutNamedGlobals = exposureContext(false);
    let firstError = "";
    try { vm.runInContext(exposure, withoutNamedGlobals); } catch (error) { firstError = String(error); }
    const apiWithout = vm.runInContext("Boolean(window.__V42_CROQUI_API__)", withoutNamedGlobals);

    const withNamedGlobals = exposureContext(true);
    let aliasError = "";
    try { vm.runInContext(exposure, withNamedGlobals); } catch (error) { aliasError = String(error); }
    const apiWith = vm.runInContext("Boolean(window.__V42_CROQUI_API__)", withNamedGlobals);

    console.log("V42_DIAG", JSON.stringify({
      firstError,
      apiWithout,
      aliasError,
      apiWith,
      canonicalAliases:{previewVisual:"pVisual",previewTitle:"pTitle",previewType:"pType"}
    }));

    expect(firstError).toContain("previewVisual is not defined");
    expect(apiWithout).toBe(false);
    expect(aliasError).toBe("");
    expect(apiWith).toBe(true);
  });
});
