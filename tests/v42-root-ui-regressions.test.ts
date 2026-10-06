import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { addResourceToSnapshot } from "../src/client/canvas-v42/croqui/resource-actions";
import { mergeV42IntoCanvasBoard } from "../src/client/canvas-v42/canvas-v42-adapter";
import { EMPTY_CANVAS_BOARD } from "../src/shared/canvas";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
const resourceState = fs.readFileSync("src/client/canvas-v42/croqui/resource-runtime-state.ts", "utf8");

describe("v42 repeated UI regressions", () => {
  it("reuses canonical settings containers instead of replacing the Studio design", () => {
    expect(settings).toContain('document.getElementById(nodeId ? "nodeSettingsPopover" : "createSettings")');
    expect(settings).toContain("openCanonicalSettings");
    expect(settings).toContain('document.getElementById("modeSummary")');
    expect(settings).toContain('document.getElementById("nodeSettingsBtn")');
    expect(settings).toContain("v42CanonicalSettings");
    expect(settings).toContain('modeSummary?.addEventListener("click"');
    expect(settings).toContain('nodeSettingsBtn?.addEventListener("click"');
    expect(settings).not.toContain("suppressLegacySettingsUi");
    expect(settings).not.toContain("data-v42-real-settings");
  });

  it("keeps connected summary in sync with the real generation config", () => {
    expect(settings).toContain("syncConnectedSummary");
    expect(settings).toContain("summaryText");
    expect(settings).toContain("summaryCount");
    expect(settings).toContain("Imagem · ${ratio} · ${resolution}");
  });

  it("does not leak DNA or Results into Recentes/other empty categories", () => {
    expect(exposure).toContain("const catOk=categories.includes(currentCat);");
    expect(exposure).not.toContain("currentCat==='recentes'||");
    expect(exposure).toContain("clearResourceSelection");
  });

  it("materializes and persists the canonical DNA image in the DNA node", () => {
    const dna:any={
      id:"dna:board",assetId:"board",name:"DNA MAJU",type:"dna",mediaKind:"image",
      cat:"dna",cats:["dna"],origin:"DNA MAJU",cls:"dna",url:"/api/library/board/content",
      source:"dna",sourceType:"identity"
    };
    const added=addResourceToSnapshot({viewport:{x:0,y:0,zoom:1},nodes:[],edges:[]},dna,{x:10,y:20});
    const node=added.snapshot.nodes[0];
    expect(node.kind).toBe("dna");
    expect(node.results[0]?.assetId).toBe("board");
    expect(node.results[0]?.assetUrl).toBe("/api/library/board/content");

    const persisted=mergeV42IntoCanvasBoard(added.snapshot,EMPTY_CANVAS_BOARD);
    const saved=persisted.nodes.find((item)=>item.id===node.id)!;
    expect(saved.kind).toBe("dna");
    expect(saved.assetId).toBe("board");
    expect(saved.assetUrl).toBe("/api/library/board/content");
    expect(saved.assetMediaKind).toBe("image");
  });

  it("keeps selector overlay above canvas and prompt cards responsive", () => {
    expect(exposure).toContain("#overlay{z-index:2147482000!important}");
    expect(exposure).not.toContain("#selector{position:relative");
    expect(settings).toContain('.node[data-type="prompt"]{height:auto!important;min-height:150px!important}');
    expect(settings).toContain("overflow-wrap:anywhere");
    expect(resourceState).toContain("withCanonicalDnaMedia");
    expect(exposure).toContain(".nodePreview.v42-real-media::before");
    expect(exposure).toContain("preview.classList.add('v42-real-media')");
    expect(exposure).toContain("z-index:2!important");
  });
  it("binds global settings before async project loading can fail", () => {
    const bindIndex = runtime.indexOf("bindRealSettingsControls(api, () => settingsState)");
    const loadIndex = runtime.indexOf("await runtime.load()");
    expect(bindIndex).toBeGreaterThan(-1);
    expect(loadIndex).toBeGreaterThan(-1);
    expect(bindIndex).toBeLessThan(loadIndex);
    expect(runtime).toContain("let settingsState: CroquiRuntimeState | null = null");
    expect(settings).toContain("CroquiRuntimeState | null");
    expect(settings).toContain("if (state) paintCreditEstimates(croqui, state)");
  });

});
