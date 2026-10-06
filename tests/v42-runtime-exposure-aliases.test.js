import fs from "node:fs";
import vm from "node:vm";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

function approvedHtml() {
  const encoded = [0,1,2]
    .map((i)=>fs.readFileSync(`canonical/v42-approved/source-0${i}.b64`,"utf8").replace(/\s+/g,""))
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

function canonicalContext() {
  const pVisual = elementStub();
  const pTitle = elementStub();
  const pType = elementStub();
  const ctx = {
    assets:[{id:"boot",name:"",type:"image",cat:"imagens",origin:"",cls:""}],
    selected:null,
    list:elementStub(),
    pVisual,
    pTitle,
    pType,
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
  return vm.createContext(ctx);
}

describe("v42 runtime exposure canonical aliases", () => {
  it("uses the actual preview aliases declared by the approved Canvas", () => {
    const source = approvedHtml();
    const lower = source.toLowerCase();
    const anchor = lower.indexOf("let currentcat='recentes';");
    const open = lower.lastIndexOf("<script", anchor);
    const openEnd = source.indexOf(">", open) + 1;
    const close = lower.indexOf("</script>", anchor);
    const mainCode = source.slice(openEnd, close);
    const exposure = fs.readFileSync("canonical/v42-approved/runtime-exposure.js.txt","utf8");

    expect(mainCode).toContain("const pTitle=document.getElementById('previewTitle');");
    expect(mainCode).toContain("const pType=document.getElementById('previewType');");
    expect(mainCode).toContain("const pVisual=document.getElementById('previewVisual');");
    expect(exposure).toContain("pVisual.replaceChildren();");
    expect(exposure).toContain("pTitle.textContent");
    expect(exposure).toContain("pType.textContent");
    expect(exposure).not.toContain("previewVisual.replaceChildren");
    expect(exposure).not.toContain("previewTitle.textContent");
    expect(exposure).not.toContain("previewType.textContent");
    expect(exposure).toContain(".previewVisual.v42-real-preview::before");

    const ctx = canonicalContext();
    expect(() => vm.runInContext(exposure, ctx)).not.toThrow();
    expect(vm.runInContext("Boolean(window.__V42_CROQUI_API__)", ctx)).toBe(true);
  });
});
