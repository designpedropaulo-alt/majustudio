import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import { gunzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function approvedHtml() {
  const encoded = [0,1,2]
    .map((i)=>fs.readFileSync(`public/v42-approved/source-0${i}.b64`,"utf8").replace(/\s+/g,""))
    .join("");
  return gunzipSync(Buffer.from(encoded,"base64")).toString("utf8");
}

describe("v42 bootstrap root-cause diagnostic", () => {
  it("prints canonical script shape and production injection ordering", () => {
    const source = approvedHtml();
    const lower = source.toLowerCase();
    const anchor = lower.indexOf("let currentcat='recentes';");
    const open = lower.lastIndexOf("<script", anchor);
    const openEnd = source.indexOf(">", open) + 1;
    const close = lower.indexOf("</script>", anchor);
    const scriptTag = source.slice(open, openEnd);
    const mainCode = source.slice(openEnd, close);
    const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt","utf8");

    const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v42-diag-"));
    const out = path.join(dir,"canvas-v42-preview.html");
    execFileSync(process.execPath,["scripts/materialize-v42-production.mjs",out],{stdio:"pipe"});
    const prod = fs.readFileSync(out,"utf8");

    const prodApi = prod.indexOf("window.__V42_CROQUI_API__");
    const prodRuntime = prod.indexOf("/assets/croqui-runtime.js?v=");
    const prodMainClose = prod.indexOf("</script>", prod.toLowerCase().indexOf("let currentcat='recentes';"));

    let combinedParse = "ok";
    try { new vm.Script(mainCode + "\n" + exposure); } catch (e) { combinedParse = String(e); }
    let separateParse = "ok";
    try { new vm.Script(exposure); } catch (e) { separateParse = String(e); }

    const declared = new Set();
    for (const match of mainCode.matchAll(/\\b(?:const|let|var|function|class)\\s+([A-Za-z_$][\\w$]*)/g)) declared.add(match[1]);
    const exposureLocal = new Set();
    for (const match of exposure.matchAll(/\\b(?:const|let|var|function|class)\\s+([A-Za-z_$][\\w$]*)/g)) exposureLocal.add(match[1]);
    for (const match of exposure.matchAll(/\\(([^)]*)\\)\\s*=>/g)) {
      for (const part of match[1].split(",")) {
        const name = part.trim().match(/^([A-Za-z_$][\\w$]*)/)?.[1];
        if (name) exposureLocal.add(name);
      }
    }
    for (const match of exposure.matchAll(/function\\s*[A-Za-z_$]*\\s*\\(([^)]*)\\)/g)) {
      for (const part of match[1].split(",")) {
        const name = part.trim().match(/^([A-Za-z_$][\\w$]*)/)?.[1];
        if (name) exposureLocal.add(name);
      }
    }
    const scrubbed = exposure
      .replace(/'(?:\\\\.|[^'\\\\])*'/g," ")
      .replace(/"(?:\\\\.|[^"\\\\])*"/g," ")
      .replace(/`(?:\\\\.|[^`\\\\])*`/g," ")
      .replace(/\\/\\*[\\s\\S]*?\\*\\//g," ")
      .replace(/\\/\\/.*$/gm," ");
    const used = new Set();
    for (const match of scrubbed.matchAll(/\\b([A-Za-z_$][\\w$]*)\\b/g)) {
      const name=match[1];
      const before=scrubbed.slice(Math.max(0,match.index-2),match.index);
      if (before.endsWith(".")) continue;
      used.add(name);
    }
    const keywords = new Set(["const","let","var","function","return","if","else","for","of","in","true","false","null","undefined","new","typeof","this","class"]);
    const globals = new Set(["window","document","Array","Boolean","String","Math","console","Object","Set","Map","URL","URLSearchParams","crypto","Number"]);
    const unresolved = [...used].filter(name=>!declared.has(name)&&!exposureLocal.has(name)&&!globals.has(name)&&!keywords.has(name)).sort();

    console.log("V42_DIAG", JSON.stringify({
      scriptTag,
      anchor,
      mainCodeLength: mainCode.length,
      mainHasAssets: /\b(?:const|let|var)\s+assets\b/.test(mainCode),
      mainHasSelected: /\b(?:const|let|var)\s+selected\b/.test(mainCode),
      mainHasList: /\b(?:const|let|var)\s+list\b/.test(mainCode),
      mainHasPreviewVisual: /\b(?:const|let|var)\s+previewVisual\b/.test(mainCode),
      exposureStarts: exposure.slice(0,160),
      combinedParse,
      separateParse,
      prodMainClose,
      prodApi,
      prodRuntime,
      apiAfterMainClose: prodApi > prodMainClose,
      runtimeAfterApi: prodRuntime > prodApi,
      prodHasBootstrap: prod.includes("__v42_bootstrap__"),
      topDeclared:[...topDeclared].sort(),
      exposureDeclared:[...exposureDeclared].sort(),
      unresolved:unresolved.map(name=>({name,htmlId:source.includes(`id="${name}"`)||source.includes(`id='${name}'`)})),
      dependencySnippets: ["assets","selected","list","previewVisual","previewTitle","previewType","search","currentCat","selectAsset","render","createNode","canvas","edges","edgeLayer","manualConfigs","nodeVariants","selectedNodes","nodeCounter","edgeCounter","currentCreateMode","prompt","createConfig","activeManualNode","showToast","send","isGenerating","buildMediaToolbarHTML","buildVariantPanelHTML","bindVariantPanel","bindQuickActions","closeManualComposer","updateEdges","svgEl"].map((name)=>{
        const declaration = new RegExp(`(?:const|let|var|function)\\s+${name}\\b`);
        const match = declaration.exec(mainCode);
        const any = mainCode.indexOf(name);
        return {
          name,
          declared: Boolean(match),
          firstOccurrence: any,
          context: any >= 0 ? mainCode.slice(Math.max(0, any-90), any+180).replace(/\\s+/g," ") : null,
          htmlId: source.includes(`id="${name}"`) || source.includes(`id='${name}'`)
        };
      })
    }));

    fs.rmSync(dir,{recursive:true,force:true});
    expect(scriptTag).toBeTruthy();
    expect(prodRuntime).toBeGreaterThan(-1);
  });
});
