import fs from "node:fs";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";

function canonicalSource() {
  const parts = [0, 1, 2].map((index) =>
    fs.readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8").replace(/\s+/g, ""),
  );
  return zlib.gunzipSync(Buffer.from(parts.join(""), "base64")).toString("utf8");
}

const SAMPLE_NAMES = [
  "MAJU editorial 01",
  "MAJU close-up",
  "Look praia 03",
  "Motion teste 05s",
  "DNA MAJU canônico",
  "Referência pose lateral",
  "Resultado campanha 01",
  "upload_look_azul.png",
];

describe("canonical v42 production resource isolation", () => {
  it("proves the approved source still contains the visual demo resources", () => {
    const source = canonicalSource();
    expect(source).toContain("const assets = [");
    for (const name of SAMPLE_NAMES) expect(source).toContain(name);
  });

  it("forces connected mode to replace the demo array before canonical code executes", () => {
    const loader = fs.readFileSync("canvas-v42-preview.html", "utf8");
    const publicLoader = fs.readFileSync("public/canvas-v42-preview.html", "utf8");
    expect(publicLoader).toBe(loader);
    expect(loader).toContain("v42_sample_assets_patch_target_missing");
    expect(loader).toContain('patchedHtml = patchedHtml.replace(sampleAssetsSource, "const assets = [];")');
    expect(loader).toContain("Carregando recursos reais…");
    expect(loader).toContain('const mainScriptAnchor = lowerHtml.indexOf("let currentcat=\'recentes\';")');
    expect(loader).toContain('lowerHtml.indexOf("</script>", mainScriptAnchor)');
  });

  it("versions the connected runtime instead of reusing a stale fixed asset URL", () => {
    const loader = fs.readFileSync("canvas-v42-preview.html", "utf8");
    expect(loader).toContain('const runtimeVersion = "v42-real-resources-20261005-1"');
    expect(loader).toContain('/assets/croqui-runtime.js?v=${runtimeVersion}');
    expect(loader).toContain('http-equiv="Cache-Control"');
  });
});
