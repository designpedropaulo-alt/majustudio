import fs from "node:fs";
import { describe, expect, it } from "vitest";

const EXPECTED_SHA256 = "b54ec5f4c50b926ae1a3eedbdd111008b7129db777c84f6b7b96fbb6a62f8e2e";
const EXPECTED_BYTES = 129801;

function decodeBase64(encoded: string) {
  const raw = atob(encoded.replace(/\s+/g, ""));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function readApprovedSource() {
  const compressedParts = [0, 1, 2].map((index) =>
    decodeBase64(fs.readFileSync(`public/v42-approved/source-0${index}.b64`, "utf8")),
  );
  const compressed = new Uint8Array(compressedParts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of compressedParts) {
    compressed.set(part, offset);
    offset += part.length;
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function sha256Hex(bytes: Uint8Array) {
  const buffer = Uint8Array.from(bytes).buffer;
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

describe("Canvas v42 approved canonical source", () => {
  it("reconstructs byte-for-byte to the approved HTML", async () => {
    const source = await readApprovedSource();
    expect(source.byteLength).toBe(EXPECTED_BYTES);
    expect(await sha256Hex(source)).toBe(EXPECTED_SHA256);
    const html = new TextDecoder("utf8").decode(source);
    expect(html).toContain("MAJUSTUDIO");
    expect(html).toContain('id="canvas"');
    expect(html).toContain('id="organizeBtn"');
    expect(html).toContain('id="prompt"');
  });

  it("keeps the canonical source byte-locked and loads one shared runtime hook contract", () => {
    const preview = fs.readFileSync("public/canvas-v42-preview.html", "utf8");
    const exposure = fs.readFileSync("public/v42-approved/runtime-exposure.js.txt", "utf8");
    const materializer = fs.readFileSync("scripts/materialize-v42-production.mjs", "utf8");
    expect(preview).toContain(EXPECTED_SHA256);
    expect(preview).toContain('fetch("/v42-approved/source-00.b64")');
    expect(preview).toContain('new DecompressionStream("gzip")');
    expect(preview).toContain("v42_prompt_drag_patch_target_missing");
    expect(preview).toContain('/v42-approved/runtime-exposure.js.txt');
    expect(preview).toContain('/assets/croqui-runtime.js?v=${runtimeVersion}');
    expect(preview).toContain("document.write(patchedHtml)");
    expect(exposure).toContain("window.__V42_CROQUI_API__");
    expect(exposure).toContain("getSelectedAsset()");
    expect(materializer).toContain("v42_sample_assets_patch_target_missing");
    expect(preview).not.toContain("CanvasV42Page");
    expect(preview).not.toContain("preview.tsx");
  });

  it("finds the resource script anchor instead of the last script in the document", async () => {
    const html = new TextDecoder("utf8").decode(await readApprovedSource());
    const lowerHtml = html.toLowerCase();
    const bodyCloseIndex = lowerHtml.lastIndexOf("</body>");
    const mainScriptAnchor = lowerHtml.indexOf("let currentcat='recentes';");
    const scriptCloseIndex = mainScriptAnchor >= 0
      ? lowerHtml.indexOf("</script>", mainScriptAnchor)
      : -1;
    expect(mainScriptAnchor).toBeGreaterThan(-1);
    expect(bodyCloseIndex).toBeGreaterThan(-1);
    expect(scriptCloseIndex).toBeGreaterThan(mainScriptAnchor);
    expect(scriptCloseIndex).toBeLessThan(bodyCloseIndex);
  });
});
