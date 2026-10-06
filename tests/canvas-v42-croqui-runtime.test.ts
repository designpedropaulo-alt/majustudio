import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { V42_APPROVED_SOURCE } from "../src/client/canvas-v42/croqui/canonical-source";

const bridge = fs.readFileSync("src/client/canvas-v42/croqui/runtime-bridge.ts", "utf8");
const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");
const settings = fs.readFileSync("src/client/canvas-v42/croqui/settings-runtime.ts", "utf8");
const generation = fs.readFileSync("src/client/canvas-v42/croqui/generation-runtime.ts", "utf8");
const interactions = fs.readFileSync("src/client/canvas-v42/croqui/resource-interactions.ts", "utf8");
const catalog = fs.readFileSync("src/client/canvas-v42/croqui/resource-catalog.ts", "utf8");
const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");

describe("Canvas v42 croqui-first runtime", () => {
  it("locks the exact approved croqui identity", () => {
    expect(V42_APPROVED_SOURCE.fileName).toBe("canvas-v42-approved.html");
    expect(V42_APPROVED_SOURCE.sha256).toBe("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(V42_APPROVED_SOURCE.byteLength).toBe(129801);
    expect(V42_APPROVED_SOURCE.styleChars).toBe(55242);
    expect(V42_APPROVED_SOURCE.scriptChars).toBe(58048);
    expect(V42_APPROVED_SOURCE.domIds).toHaveLength(48);
    expect(V42_APPROVED_SOURCE.runtimeFunctions).toHaveLength(56);
  });

  it("uses adapters instead of rebuilding the visual canvas", () => {
    expect(bridge).toContain("loadV42Project");
    expect(bridge).toContain("saveV42Project");
    expect(bridge).toContain("executeV42ImageGeneration");
    expect(bridge).toContain("uploadV42Files");
    expect(bridge).toContain("loadV42Resources(this.projectId)");
    expect(bridge).toContain("setV42Favorite");
    expect(bridge).toContain("applyV42ResultAction");
    expect(bridge).not.toContain("CanvasV42Page");
    expect(bridge).not.toContain("LegacyCanvasPage");
    expect(bridge).not.toContain("react");
  });

  it("routes persisted v42 video nodes through the real video backends with the selected config", () => {
    expect(bridge).toContain("async generateVideo");
    expect(bridge).toContain('source.kind === "video_animate"');
    expect(bridge).toContain("executeCanvasImageAnimation");
    expect(bridge).toContain('source.kind === "video_replicate"');
    expect(bridge).toContain("executeCanvasVideoReplication");
    expect(bridge).toContain("coerceV42AnimationConfig");
    expect(bridge).toContain("coerceV42MotionConfig");
    expect(generation).toContain("runtime.generateVideo({ sourceNodeId: nodeId, snapshot, config })");
    expect(generation).not.toContain("Vídeo por prompt ainda não está conectado");
    expect(generation).toContain("Vídeo precisa de uma fonte.");
  });

  it("uses a project-scoped Results + DNA resource catalog", () => {
    expect(runtime).toContain("buildCroquiResourceCatalog(state.resources)");
    expect(interactions).toContain("croqui.getSelectedAsset()");
    expect(catalog).toContain("resources.dna?.identityBoard");
    expect(catalog).toContain('cat: "resultados"');
    expect(catalog).toContain('cats: ["resultados"]');
    expect(catalog).not.toContain("for (const asset of resources.assets)");
    expect(catalog).not.toContain("for (const reference of resources.references)");
    expect(runtime).not.toContain("configureProjectResourcePicker");
    expect(runtime).not.toContain("hiddenCollections");
    expect(runtime).not.toContain("resultsButton");
    expect(exposure).toContain("categories.includes(currentCat)");
    expect(exposure).toContain("paintResourcePreview");
    expect(exposure).toContain("getSelectedAsset()");
    expect(exposure).toContain("v42-real-preview");
    expect(exposure).toContain("objectFit='contain'");
    expect(exposure).toContain("setResourcePreviewVisible(false)");
    expect(exposure).toContain("child.style.visibility=visible?'':'hidden'");
    expect(exposure).toContain("clearResourceSelection(message='')");
    expect(runtime).not.toContain('name: "DNA MAJU canônico"');
    expect(settings).toContain("installResponsiveRuntimeStyles");
    expect(settings).toContain("@media (max-width:760px)");
    expect(settings).toContain("overflow-wrap:anywhere");
    expect(settings).toContain("text-overflow:ellipsis");
    expect(settings).toContain("openCanonicalSettings");
    expect(settings).toContain('#modeSummary,#nodeSettingsBtn,.modeBtn,.nodeSettingsBtn');
    expect(settings).toContain('trigger.id === "modeSummary"');
  });
});
