import fs from "node:fs";
import { describe, expect, it } from "vitest";

function decodeBase64(encoded: string) {
  const raw = atob(encoded.replace(/\s+/g, ""));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function canonicalSource() {
  const compressedParts = [0, 1, 2].map((index) =>
    decodeBase64(fs.readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8")),
  );
  const compressed = new Uint8Array(compressedParts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of compressedParts) { compressed.set(part, offset); offset += part.length; }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return new TextDecoder("utf8").decode(bytes);
}

const SAMPLE_NAMES = ["MAJU editorial 01","MAJU close-up","Look praia 03","Motion teste 05s","DNA MAJU canônico","Referência pose lateral","Resultado campanha 01","upload_look_azul.png"];

describe("canonical v42 production resource isolation", () => {
  it("proves the approved source still contains visual demo resources only in the immutable croqui", async () => {
    const source = await canonicalSource();
    expect(source).toContain("const assets = [");
    for (const name of SAMPLE_NAMES) expect(source).toContain(name);
  });

  it("loads one shared connected resource contract instead of duplicating runtime patch logic", () => {
    const loader = fs.readFileSync("canvas-v42-preview.html", "utf8");
    const publicLoader = fs.readFileSync("public/canvas-v42-preview.html", "utf8");
    const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
    expect(publicLoader).toBe(loader);
    expect(loader).toContain("/v42-approved/runtime-exposure.js.txt");
    expect(loader).toContain("Carregando recursos reais…");
    expect(exposure).toContain("assets.splice(0,assets.length)");
    expect(exposure).toContain("selected=null");
    expect(exposure).toContain("const catOk=categories.includes(currentCat);");
    expect(exposure).not.toContain("currentCat==='recentes'||");
    expect(exposure).toContain("clearResourceSelection");
    expect(exposure).toContain("visible[0]||null");
    expect(exposure).not.toContain("visible[0]||assets[0]");
    expect(exposure).toContain("paintResourcePreview");
    expect(exposure).toContain("if(!selected||!assets.some(item=>item.id===selected.id)||!visible.some(item=>item.id===selected.id)) return null");
  });

  it("versions the connected runtime instead of reusing a stale fixed asset URL", () => {
    const loader = fs.readFileSync("canvas-v42-preview.html", "utf8");
    expect(loader).toContain('const runtimeVersion = "v42-resource-selector-20261005-2"');
    expect(loader).toContain('/assets/croqui-runtime.js?v=${runtimeVersion}');
    expect(loader).toContain('http-equiv="Cache-Control"');
  });
});
