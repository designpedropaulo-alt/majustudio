import fs from "node:fs";
import { describe, expect, it } from "vitest";

const page = fs.readFileSync("src/client/canvas-v42/CanvasV42Page.tsx", "utf8");
const css = fs.readFileSync("src/client/canvas-v42/canvas-v42.css", "utf8");
const preview = fs.readFileSync("src/client/canvas-v42/preview.tsx", "utf8");
const html = fs.readFileSync("canvas-v42-preview.html", "utf8");

describe("Canvas v42 isolated preview", () => {
  it("does not import or render the legacy Canvas", () => {
    expect(page).not.toContain("LegacyCanvasPage");
    expect(page).not.toContain('from "../CanvasPage"');
    expect(page).not.toContain('from "./CanvasPage"');
    expect(preview).toContain('from "./CanvasV42Page"');
  });

  it("has its own standalone literal croqui preview entrypoint", () => {
    expect(html).toContain("b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e");
    expect(html).toContain('fetch("/v42-approved/source-00.b64")');
    expect(html).toContain("document.write(patchedHtml)");
    expect(html).toContain("v42_prompt_drag_patch_target_missing");
    expect(html).not.toContain('/src/client/canvas-v42/preview.tsx');
    expect(preview).toContain("<CanvasV42Page");
    expect(preview).toContain("initialSnapshot={snapshot}");
    expect(preview).toContain("onSnapshotChange={onSnapshotChange}");
    expect(preview).toContain("persistenceLabel={status}");
  });

  it("preserves the approved v42 shell and composer", () => {
    expect(css).toContain("height:58px");
    expect(css).toContain("background:#000");
    expect(css).toContain("bottom:30px");
    expect(css).toContain("width:min(600px,calc(100vw - 140px))");
    expect(page).toContain(">Imagem</button>");
    expect(page).toContain(">Vídeo</button>");
    expect(page).toContain(">Organizar</button>");
  });

  it("contains the approved free-canvas interactions", () => {
    expect(page).toContain("function onWheel");
    expect(page).toContain("function beginMarquee");
    expect(page).toContain("function magneticTarget");
    expect(page).toContain("function startPaletteDrag");
    expect(page).toContain("function organize");
    expect(page).toContain("function runNode");
  });

  it("keeps prompt editing and real multiple refs inside their nodes", () => {
    expect(page).toContain('className="v42PromptNodeInput"');
    expect(page).toContain('className="v42RefGroup"');
    expect(page).toContain('pickFiles(node.id, "references")');
    expect(page).toContain('multiple={uploadTarget?.mode === "references"}');
    expect(page).toContain("setViewerNodeId(node.id)");
  });
});
