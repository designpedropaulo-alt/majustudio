import fs from "node:fs";
import { describe, expect, it } from "vitest";

function decodeBase64(encoded: string) {
  const raw = atob(encoded.replace(/\s+/g, ""));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function canonicalSource() {
  const compressedParts = [0, 1, 2].map((index) =>
    decodeBase64(fs.readFileSync(`canonical/v42-approved/source-0${index}.b64`, "utf8")),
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
    const exposure = fs.readFileSync("canonical/v42-approved/runtime-exposure.js.txt", "utf8");
    const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
    expect(materializer).toContain("runtime-exposure.js.txt");
    expect(materializer).toContain("Carregando recursos reais…");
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

  it("versions the connected runtime from the built runtime bytes", () => {
    const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
    expect(materializer).toContain('createHash("sha256").update(runtimeVersionInput)');
    expect(materializer).toContain('/assets/croqui-runtime.js?v=${RUNTIME_VERSION}');
    expect(materializer).not.toContain("v42-resource-selector-20261005-2");
  });
});
