import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, it } from "vitest";

function around(source: string, needle: string, radius = 1200) {
  const index = source.indexOf(needle);
  return { needle, index, snippet: index < 0 ? "NOT_FOUND" : source.slice(Math.max(0,index-radius), Math.min(source.length,index+radius)) };
}

function allAround(source: string, needle: string, radius = 500) {
  const out = [];
  let from = 0;
  while (true) {
    const index = source.indexOf(needle, from);
    if (index < 0) break;
    out.push({ index, snippet: source.slice(Math.max(0,index-radius), Math.min(source.length,index+radius)) });
    from = index + needle.length;
  }
  return out.slice(0, 20);
}

describe("v42 click layer proof", () => {
  it("prints production CSS/listener evidence around modeSummary", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v42-layer-proof-"));
    const output = path.join(dir, "canvas-v42-preview.html");
    try {
      execFileSync(process.execPath, ["scripts/materialize-v42-production.mjs", output], { stdio: "pipe" });
      const html = fs.readFileSync(output, "utf8");
      const evidence = {
        modeSummaryMarkup: around(html, 'id="modeSummary"'),
        promptBoxCss: around(html, ".promptBox"),
        promptRightCss: around(html, ".promptRight"),
        modeBtnCss: around(html, ".modeBtn"),
        createSettingsCss: around(html, ".createSettings"),
        selectorCss: around(html, "#selector"),
        overlayCss: around(html, "#overlay"),
        pointerEvents: allAround(html, "pointer-events"),
        highZ: allAround(html, "z-index"),
        promptDockMarkup: around(html, 'class="promptDock"', 2200),
        canvasMarkup: around(html, 'id="canvas"', 2200),
        canvasPointerDown: around(html, "canvas.addEventListener('pointerdown'", 2600),
        promptListeners: allAround(html, "promptBox"),
        modeSummaryListeners: allAround(html, "modeSummary.addEventListener"),
        documentClicks: allAround(html, "document.addEventListener('click'"),
        documentPointerDowns: allAround(html, "document.addEventListener('pointerdown'"),
      };
      throw new Error("V42_CLICK_LAYER_PROOF\n" + JSON.stringify(evidence, null, 2));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
