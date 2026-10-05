import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import * as ts from "typescript";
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

    const mainAst = ts.createSourceFile("main.js", mainCode, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const exposureAst = ts.createSourceFile("exposure.js", exposure, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const topDeclared = new Set();
    for (const stmt of mainAst.statements) {
      if (ts.isVariableStatement(stmt)) for (const d of stmt.declarationList.declarations) if (ts.isIdentifier(d.name)) topDeclared.add(d.name.text);
      if (ts.isFunctionDeclaration(stmt) && stmt.name) topDeclared.add(stmt.name.text);
      if (ts.isClassDeclaration(stmt) && stmt.name) topDeclared.add(stmt.name.text);
    }
    const exposureDeclared = new Set();
    function collectDeclared(node) {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) exposureDeclared.add(node.name.text);
      if (ts.isFunctionDeclaration(node) && node.name) exposureDeclared.add(node.name.text);
      if (ts.isParameter(node) && ts.isIdentifier(node.name)) exposureDeclared.add(node.name.text);
      ts.forEachChild(node, collectDeclared);
    }
    collectDeclared(exposureAst);
    const used = new Set();
    function collectUsed(node) {
      if (ts.isIdentifier(node)) {
        const p=node.parent;
        const declarationName = (ts.isVariableDeclaration(p)||ts.isFunctionDeclaration(p)||ts.isParameter(p)||ts.isClassDeclaration(p)) && p.name===node;
        const propertyName = (ts.isPropertyAccessExpression(p) && p.name===node) || (ts.isPropertyAssignment(p) && p.name===node && !p.initializer===node);
        const objectKey = (ts.isPropertyAssignment(p)||ts.isMethodDeclaration(p)||ts.isPropertyDeclaration(p)) && p.name===node;
        if (!declarationName && !propertyName && !objectKey) used.add(node.text);
      }
      ts.forEachChild(node, collectUsed);
    }
    collectUsed(exposureAst);
    const globals = new Set(["window","document","Array","Boolean","String","Math","console","Object","Set","Map","URL","URLSearchParams","crypto","Number"]);
    const unresolved = [...used].filter(name=>!topDeclared.has(name)&&!exposureDeclared.has(name)&&!globals.has(name)).sort();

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
